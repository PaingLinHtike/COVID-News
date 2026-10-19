<?php
namespace Database\Seeders;
use Illuminate\Database\Seeder;
use App\Models\Category;
class NewsSeeder extends Seeder
{
    public function run()
    {
        $categories=[
            ['vaccines','Vaccines','Boosters, rollout and vaccine news','syringe'],
            ['variants','Variants','Variant surveillance and research','virus'],
            ['treatments','Treatments','Treatment and recovery news','pill'],
            ['research','Research','Studies and clinical trials','microscope'],
            ['public-health','Public Health','Guidance and community health','building'],
            ['long-covid','Long COVID','Long-term recovery and support','heart'],
            ['prevention','Prevention','Masks, ventilation and prevention','shield'],
        ];
        foreach ($categories as $i=>$c) Category::firstOrCreate(['slug'=>$c[0]],['name'=>$c[1],'description'=>$c[2],'icon_key'=>$c[3],'sort_order'=>$i,'is_active'=>true]);
        // Intentionally no fabricated articles, live feed URLs, admins, or credentials.
    }
}
