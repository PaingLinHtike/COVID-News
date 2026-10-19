<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\Knowledge\KnowledgeCsvImporter;
use Illuminate\Console\Command;

class ImportKnowledge extends Command
{
    protected $signature = 'knowledge:import
        {path : Absolute or project-relative CSV path}
        {--name=COVID-19 historical knowledge : Dataset display name}
        {--version=v1 : Dataset version}
        {--user= : Optional importing user email}';
    protected $description = 'Import a reviewed-format historical COVID-19 Q&A CSV into PostgreSQL';

    public function handle(KnowledgeCsvImporter $importer)
    {
        $user = null;
        if ($this->option('user')) {
            $user = User::where('email', strtolower(trim($this->option('user'))))->first();
            if (!$user) {
                $this->error('The importing user email was not found.');
                return 1;
            }
        }

        $path = $this->argument('path');
        if (!preg_match('/^(?:[A-Za-z]:[\\\\\/]|\/)/', $path)) {
            $path = base_path($path);
        }
        try {
            $result = $importer->import($path, $this->option('name'), $this->option('version'), $user);
        } catch (\Throwable $error) {
            $this->error($error->getMessage());
            return 1;
        }

        $documentCount = $result->documents->count();
        $entryCount = $result->documents->sum(function ($document) { return $document->entries->count(); });
        $this->info("Imported {$entryCount} knowledge entries from {$documentCount} source documents.");
        $this->line('Import ID: '.$result->id);
        $this->warn('Every entry is unreviewed and excluded from RAG until you review it.');
        return 0;
    }
}
