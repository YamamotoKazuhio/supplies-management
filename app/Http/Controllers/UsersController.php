<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class UsersController extends Controller
{
    private array $allowedDepartments = [
        'システム部',
        '総務部',
        '営業部',
        '開発部',
        '製造部',
    ];

    private array $allowedRoles = [
        'Class_B',
        'Class_K',
        'Class_NA',
    ];

    public function index(Request $request)
    {
        if (!Auth::user()->is_admin) {
            abort(403);
        }

        if ($request->expectsJson()) {
            $query = User::query();

            if ($department = $request->input('department')) {
                $query->where('department', $department);
            }

            if ($employeeId = $request->input('employee_id')) {
                $query->where('employee_number', 'like', "%{$employeeId}%");
            }

            if ($name = $request->input('name')) {
                $query->where('name', 'like', "%{$name}%");
            }

            if ($roleClass = $request->input('role_class')) {
                $query->where('role', $roleClass);
            }

            $paginator = $query->orderBy('id')->paginate(10);

            $paginator->getCollection()->transform(function (User $user) {
                $arr = $user->toArray();
                $arr['employee_id'] = $user->employee_id;
                $arr['role_class'] = $user->role_class;
                return $arr;
            });

            return response()->json($paginator);
        }

        return Inertia::render('Users');
    }

    public function store(Request $request)
    {
        if (!Auth::user()->is_admin) {
            abort(403);
        }

        $validated = $request->validate([
            'employee_id' => [
                'required',
                'string',
                'max:255',
                Rule::unique('portalsight.users', 'employee_number'),
            ],
            'name' => 'required|string|max:255',
            'department' => 'required|in:' . implode(',', $this->allowedDepartments),
            'role_class' => 'required|in:' . implode(',', $this->allowedRoles),
            'email' => [
                'required',
                'email',
                Rule::unique('portalsight.users', 'email'),
            ],
            'password' => 'required|string|min:6',
        ]);

        User::create([
            'employee_number' => $validated['employee_id'],
            'name' => $validated['name'],
            'department' => $validated['department'],
            'role' => $validated['role_class'],
            'email' => $validated['email'],
            'is_admin' => ($validated['department'] === 'システム部') ? 1 : 0,
            'password' => Hash::make($validated['password']),
        ]);

        return response()->json(['message' => 'ユーザーを登録しました。']);
    }

    public function update(Request $request, $id)
    {
        if (!Auth::user()->is_admin) {
            abort(403);
        }

        $user = User::findOrFail($id);

        $validated = $request->validate([
            'employee_id' => [
                'required',
                'string',
                'max:255',
                Rule::unique('portalsight.users', 'employee_number')->ignore($user->id),
            ],
            'name' => 'required|string|max:255',
            'department' => 'required|in:' . implode(',', $this->allowedDepartments),
            'role_class' => 'required|in:' . implode(',', $this->allowedRoles),
            'email' => [
                'required',
                'email',
                Rule::unique('portalsight.users', 'email')->ignore($user->id),
            ],
        ]);

        $updateData = [
            'employee_number' => $validated['employee_id'],
            'name' => $validated['name'],
            'department' => $validated['department'],
            'role' => $validated['role_class'],
            'email' => $validated['email'],
            'is_admin' => ($validated['department'] === 'システム部') ? 1 : 0,
        ];

        if ($request->filled('password')) {
            $updateData['password'] = Hash::make($request->password);
        }

        $user->update($updateData);

        return response()->json(['message' => 'ユーザー情報を更新しました。']);
    }

    public function destroy($id)
    {
        if (!Auth::user()->is_admin) {
            abort(403);
        }

        $user = User::findOrFail($id);

        if ((int) $user->id === (int) Auth::id()) {
            return response()->json(['error' => '自分自身を削除することはできません。'], 403);
        }

        $user->delete();

        return response()->json(['message' => 'ユーザーを削除しました。']);
    }
}