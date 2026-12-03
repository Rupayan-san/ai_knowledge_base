import { ApiError } from "../../utils/ApiError.utils.ts";
import pool from "../config/database.config.ts";


const semanticSearch = async (queryEmbedding: number[]) => {
    const client = await pool.connect();
    const vector = `[${queryEmbedding.join(",")}]`;

    try{
        
        const result = await client.query(
            `
            SELECT
            id,
            content,
            embedding <=> $1::vector AS distance
            FROM document_chunks
            ORDER BY embedding <=> $1::vector
            LIMIT 5;
            `,
            [vector]
        )
        return result.rows
    }
    catch(error){
        throw new ApiError(500, "Error in semantic search")
    }
    finally{
        client.release();
    }
}

export default semanticSearch;