interface RetrievedChunk {
    id: string;
    content: string;
    distance: number;
}

const contextAssembly = (chunks: RetrievedChunk[]) => {
    const context = chunks
        .map((chunk) => chunk.content)
        .join("\n\n");

    return {
        context,
        sources: chunks.map((chunk) => ({
            id: chunk.id,
            distance: chunk.distance
        }))
    };
};

export default contextAssembly;