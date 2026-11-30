<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Category;

class CategorySeeder extends Seeder
{
    public function run(): void
    {
        Category::create(['name' => '文房具']);
        Category::create(['name' => 'PC周辺機器']);
        Category::create(['name' => 'OA消耗品']);
        Category::create(['name' => '作業着']);
        Category::create(['name' => '安全靴']);
    }
}