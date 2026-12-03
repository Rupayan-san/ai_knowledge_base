import pool from "../src/config/database.config.ts";
import { generateEmbeddings } from "../src/services/embedding.service.ts";
import { storeChunks } from "../src/services/documentStorage.service.ts";
import { semanticSearch } from "../src/services/semanticSearch.service.ts";
import { ApiError } from "../utils/ApiError.utils.ts";

let passed = 0;
let failed = 0;

const runTest = async (testName: string, fn: () => Promise<void>) => {
    try {
        await fn();
        console.log(`  PASSED: ${testName}`);
        passed++;
    } catch (err: any) {
        console.error(`  FAILED: ${testName}`);
        console.error(`     Error: ${err.message || err}`);
        failed++;
    }
};

const main = async () => {
    console.log("\n=================================");
    console.log("  Running Semantic Search Tests  ");
    console.log("=================================\n");

    let testDocumentId: string | null = null;
    let initialChunkCount = 0;

    try {
        const countRes = await pool.query("SELECT COUNT(*)::int AS count FROM document_chunks");
        initialChunkCount = countRes.rows[0].count;

        // Seed a temporary test document and 6 distinct chunks (to also verify LIMIT 5)
        const docRes = await pool.query(
            `INSERT INTO documents (file_name, mime_type) VALUES ($1, $2) RETURNING id`,
            ["semantic-search-test.txt", "text/plain"]
        );
        testDocumentId = docRes.rows[0].id;

        const sampleTexts = [
            "pgvector enables storing 1536-dimensional vector embeddings and running cosine distance similarity search in PostgreSQL.",
            "Express.js is a minimal and flexible Node.js web application framework for building REST APIs.",
            "To cook authentic pasta carbonara, combine eggs, pecorino cheese, guanciale, and freshly cracked black pepper.",
            "TypeScript adds static type definitions to JavaScript to catch errors at compile time.",
            "The solar system consists of the Sun and eight planets orbiting around it, including Earth and Mars.",
            "Docker containers package software and its dependencies into isolated units for consistent deployment.",
        ];

        const embeddings = await Promise.all(sampleTexts.map((text) => generateEmbeddings(text)));
        const chunks = sampleTexts.map((content, index) => ({
            content,
            embedding: embeddings[index],
        }));

        await storeChunks(testDocumentId!, chunks);

        // Test 1: Semantic relevance ranking & result structure
        await runTest("1. Ranks semantically closest chunk first with valid fields", async () => {
            const queryEmbedding = await generateEmbeddings(
                "How do I perform vector similarity search in a Postgres database?"
            );
            const results = await semanticSearch(queryEmbedding);

            if (!Array.isArray(results) || results.length === 0) {
                throw new Error("Expected non-empty search results");
            }

            const top = results[0];
            if (!top.id || typeof top.content !== "string" || typeof top.distance !== "number") {
                throw new Error(`Unexpected row shape: ${JSON.stringify(top)}`);
            }

            if (!top.content.includes("pgvector")) {
                throw new Error(`Expected top result to be about pgvector, got: "${top.content}"`);
            }
        });

        // Test 2: Ascending distance ordering and LIMIT 5 enforcement
        await runTest("2. Returns at most 5 results ordered by ascending cosine distance", async () => {
            const queryEmbedding = await generateEmbeddings("Italian pasta recipe with cheese and eggs");
            const results = await semanticSearch(queryEmbedding);

            if (results.length > 5) {
                throw new Error(`Expected at most 5 results (LIMIT 5), got ${results.length}`);
            }

            for (let i = 1; i < results.length; i++) {
                if (results[i].distance < results[i - 1].distance) {
                    throw new Error(
                        `Results not sorted ascending at index ${i}: ${results[i - 1].distance} > ${results[i].distance}`
                    );
                }
            }

            if (!results[0].content.includes("carbonara")) {
                throw new Error(`Expected pasta carbonara chunk first, got: "${results[0].content}"`);
            }
        });

        // Test 3: Exact embedding match yields ~0 cosine distance
        await runTest("3. Identical embedding yields near-zero distance", async () => {
            const results = await semanticSearch(embeddings[5]); // Docker chunk embedding

            if (results.length === 0) {
                throw new Error("Expected results for identical embedding");
            }
            if (!results[0].content.includes("Docker")) {
                throw new Error(`Expected Docker chunk first, got: "${results[0].content}"`);
            }
            if (results[0].distance > 1e-4) {
                throw new Error(`Expected near-zero distance, got ${results[0].distance}`);
            }
        });

        // Test 4: Invalid embedding dimension throws ApiError 500
        await runTest("4. Invalid embedding dimension throws ApiError 500", async () => {
            let threw = false;
            try {
                await semanticSearch([0.1, 0.2, 0.3]);
            } catch (err: any) {
                threw = true;
                if (!(err instanceof ApiError) || err.statusCode !== 500) {
                    throw new Error(`Expected ApiError 500, got: ${err}`);
                }
            }

            if (!threw) {
                throw new Error("Expected invalid embedding dimension to throw ApiError 500");
            }
        });
    } finally {
        if (testDocumentId) {
            await pool.query("DELETE FROM documents WHERE id = $1", [testDocumentId]);
        }

        // Test 5: Verify empty database returns empty array when no pre-existing rows exist
        if (initialChunkCount === 0) {
            await runTest("5. Returns empty array when no chunks exist in database", async () => {
                const zeroVector = new Array(1536).fill(0.01);
                const results = await semanticSearch(zeroVector);
                if (!Array.isArray(results) || results.length !== 0) {
                    throw new Error(`Expected empty array, got ${results.length} rows`);
                }
            });
        }

        await pool.end();
    }

    console.log("\n=================================");
    console.log(`  Summary: ${passed} passed, ${failed} failed`);
    console.log("=================================\n");

    if (failed > 0) {
        process.exit(1);
    }
};

main();
