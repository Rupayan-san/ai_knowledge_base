import pool from "../config/database.config.ts";

interface Chunk {
    content: string;
    embedding: number[];
}

export async function storeChunks(
    documentId: string,
    chunks: Chunk[]
) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        for (let i = 0; i < chunks.length; i++) {
            const chunk = chunks[i];

            const vector = `[${chunk.embedding.join(",")}]`;

            await client.query(
                `INSERT INTO document_chunks
                (document_id, chunk_index, content, embedding)
                VALUES ($1, $2, $3, $4::vector)`,
                [
                    documentId,
                    i,
                    chunk.content,
                    vector
                ]
            );
        }

        await client.query("COMMIT");

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;

    } finally {
        client.release();
    }
}