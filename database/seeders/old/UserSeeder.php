<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\User;
use Illuminate\Support\Facades\Hash;

class UserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $departments = [
            'システム部' => 'sys',
            '総務部' => 'soumu',
            '営業部' => 'eigyo',
            '開発部' => 'kaihatsu',
            '製造部' => 'seizo',
        ];

        $users = [];
        $empIndex = 1;

        foreach ($departments as $dept => $prefix) {
            // is_admin はシステム部 (1)、それ以外 (0)
            $isAdmin = ($dept === 'システム部') ? 1 : 0;

            for ($i = 1; $i <= 10; $i++) {
                $employeeId = 'EMP' . sprintf('%03d', $empIndex);

                // 職位・ロールの割り当て (1人目: B級職, 2人目: K級職, 3〜10人目: 一般職)
                if ($i === 1) {
                    $roleClass = 'Class_B';
                } elseif ($i === 2) {
                    $roleClass = 'Class_K';
                } else {
                    $roleClass = 'Class_NA';
                }

                // メールアドレスと氏名の特例指定
                if ($dept === 'システム部' && $i === 1) {
                    $email = 'admin@example.com';
                    $name = 'システム 部長';
                } elseif ($dept === '総務部' && $i === 3) {
                    $email = 'test@example.com';
                    $name = '総務 太郎';
                } else {
                    $email = "{$prefix}_{$i}@example.com";
                    $name = "{$dept} 職員{$i}";
                }

                $users[] = [
                    'employee_id' => $employeeId,     // ← 修正: employee_number から変更
                    'name' => $name,
                    'department' => $dept,
                    'email' => $email,
                    'password' => Hash::make('Passw0rd!'),
                    'is_admin' => $isAdmin,
                    'role' => $roleClass,
                ];

                $empIndex++;
            }
        }

        foreach ($users as $user) {
            User::create($user);
        }
    }
}