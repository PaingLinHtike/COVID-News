<?php
namespace Database\Seeders;
use Database\Factories\NewsCandidateFactory;
use Illuminate\Database\Seeder;
class NewsDemoSeeder extends Seeder
{
    public function run()
    {
        if (!app()->environment(['local','testing'])) throw new \RuntimeException('Demo fixtures are only allowed in local/testing environments.');
        $this->call(NewsSeeder::class);
        NewsCandidateFactory::new()->create();
        // Deliberately pending; /pending can deliver a preview after the bot is configured.
    }
}
