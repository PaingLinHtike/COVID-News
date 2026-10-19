<?php

return [
    'required_headers' => ['source', 'url', 'question', 'answer'],
    'max_rows' => (int) env('KNOWLEDGE_IMPORT_MAX_ROWS', 50000),
    'max_file_bytes' => 50 * 1024 * 1024,
    'max_question_chars' => 10000,
    'max_answer_chars' => 100000,
];
