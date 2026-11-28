# Database Tables

## 1. documents

| Column | Data Type | Constraints |
|---|---|---|
| id | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() |
| file_name | TEXT | NOT NULL |
| mime_type | TEXT | NULL |
| created_at | TIMESTAMP | DEFAULT NOW() |

## 2. document_chunks

| Column | Data Type | Constraints |
|---|---|---|
| id | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() |
| document_id | UUID | FOREIGN KEY → documents(id), ON DELETE CASCADE |
| chunk_index | INTEGER | NOT NULL |
| content | TEXT | NOT NULL |
| embedding | VECTOR(1536) | NOT NULL |