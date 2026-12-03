import { ApiError } from "../../utils/ApiError.utils.ts";
import { openai } from "../config/openai.config.ts";

export const generateEmbeddings = async (text: string) => {
    try {
        const response = await openai.embeddings.create({
            model: "text-embedding-3-small",
            input: text
        });
        return response.data[0].embedding;
    } 
    catch (error) {
        throw new ApiError(500, "Error while generating embeddings")
    }
};