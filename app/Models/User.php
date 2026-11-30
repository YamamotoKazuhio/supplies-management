<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * 親サイト（PortalSight）のデータベース接続を使用する
     */
    protected $connection = 'portalsight';

    protected $table = 'users';

    protected $fillable = [
        'employee_id',
        'employee_number',
        'name',
        'department',
        'role_class', // 'Class_B', 'Class_K', 'Class_NA'
        'role',       // PortalSight側の職域・役職カラム
        'is_admin',   // 0 または 1
        'email',
        'password',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_admin' => 'integer',
        ];
    }

    /**
     * employee_id アクセサ / ミューテタ -> PortalSight側の employee_number へマッピング
     */
    public function getEmployeeIdAttribute(): ?string
    {
        return $this->attributes['employee_number'] ?? null;
    }

    public function setEmployeeIdAttribute(?string $value): void
    {
        $this->attributes['employee_number'] = $value;
    }

    /**
     * role_class アクセサ / ミューテタ -> PortalSight側の role へマッピング
     */
    public function getRoleClassAttribute(): ?string
    {
        return $this->attributes['role'] ?? null;
    }

    public function setRoleClassAttribute(?string $value): void
    {
        $this->attributes['role'] = $value;
    }

    /**
     * 部署がシステム部かどうかで is_admin を自動連動させるモデル保存時の処理
     */
    protected static function booted()
    {
        static::saving(function ($user) {
            if ($user->department === 'システム部') {
                $user->is_admin = 1;
            } else {
                $user->is_admin = 0;
            }
        });
    }
}