import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { Head, router, usePage } from '@inertiajs/react';

export default function Users() {
    const { auth, initialUsers } = usePage().props;
    const currentUser = auth?.user;
    const isAdmin = Number(currentUser?.is_admin) === 1 || currentUser?.department === 'システム部';
    const currentUserClass = currentUser?.role_class || currentUser?.role || '';
    const roleLabel = isAdmin ? '管理者' : (currentUserClass || '一般');

    const initialList = Array.isArray(initialUsers)
        ? initialUsers
        : (initialUsers?.data || []);

    const [users, setUsers] = useState(initialList);
    const [pagination, setPagination] = useState({
        current_page: initialUsers?.current_page || 1,
        last_page: initialUsers?.last_page || 1,
        total: initialUsers?.total ?? initialList.length,
        from: initialUsers?.from ?? (initialList.length > 0 ? 1 : 0),
        to: initialUsers?.to ?? initialList.length,
    });

    const [filters, setFilters] = useState({
        department: '',
        employee_id: '',
        name: '',
        role_class: '',
    });
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState(null);

    const [form, setForm] = useState({
        employee_id: '',
        name: '',
        department: 'システム部',
        role_class: 'Class_NA',
        email: '',
        password: '',
        password_confirmation: '',
    });

    const fetchUsers = (currentFilters = filters, page = 1) => {
        const params = { page };
        if (currentFilters.department) params.department = currentFilters.department;
        if (currentFilters.employee_id) params.employee_id = currentFilters.employee_id;
        if (currentFilters.name) params.name = currentFilters.name;
        if (currentFilters.role_class) params.role_class = currentFilters.role_class;

        axios.get('/users', { params })
            .then(response => {
                const res = response.data;
                if (Array.isArray(res)) {
                    setUsers(res);
                    setPagination({
                        current_page: 1,
                        last_page: 1,
                        total: res.length,
                        from: res.length > 0 ? 1 : 0,
                        to: res.length,
                    });
                } else {
                    const list = res.data || [];
                    setUsers(list);
                    setPagination({
                        current_page: res.current_page || 1,
                        last_page: res.last_page || 1,
                        total: res.total ?? list.length,
                        from: res.from ?? (list.length > 0 ? 1 : 0),
                        to: res.to ?? list.length,
                    });
                }
            })
            .catch(error => console.error('Error fetching users:', error));
    };

    useEffect(() => {
        if (!initialUsers) {
            fetchUsers(filters, 1);
        }
        const handlePageShow = (event) => {
            if (event.persisted) window.location.reload();
        };
        window.addEventListener('pageshow', handlePageShow);
        return () => window.removeEventListener('pageshow', handlePageShow);
    }, []);

    const handleFilterChange = (field, value) => {
        const nextFilters = {
            ...filters,
            [field]: value,
        };
        setFilters(nextFilters);
        fetchUsers(nextFilters, 1);
    };

    const handleResetFilters = () => {
        const emptyFilters = {
            department: '',
            employee_id: '',
            name: '',
            role_class: '',
        };
        setFilters(emptyFilters);
        fetchUsers(emptyFilters, 1);
    };

    const handlePageChange = (page) => {
        if (page < 1 || page > pagination.last_page || page === pagination.current_page) {
            return;
        }
        fetchUsers(filters, page);
    };

    // 表示するページ番号（最大5つ）を計算
    const visiblePageNumbers = useMemo(() => {
        const { current_page, last_page } = pagination;
        const maxButtons = 5;

        if (last_page <= maxButtons) {
            return Array.from({ length: last_page }, (_, i) => i + 1);
        }

        let start = current_page - Math.floor(maxButtons / 2);
        let end = start + maxButtons - 1;

        if (start < 1) {
            start = 1;
            end = maxButtons;
        }

        if (end > last_page) {
            end = last_page;
            start = Math.max(1, end - maxButtons + 1);
        }

        return Array.from({ length: end - start + 1 }, (_, i) => start + i);
    }, [pagination.current_page, pagination.last_page]);

    const handleLogout = () => {
        router.post(route('logout'));
    };

    const getRoleClassLabel = (roleClass) => {
        switch (roleClass) {
            case 'Class_B': return 'B級職';
            case 'Class_K': return 'K級職';
            case 'Class_NA': return '一般職';
            default: return roleClass || '未設定';
        }
    };

    const getRoleClassBadgeClass = (roleClass) => {
        switch (roleClass) {
            case 'Class_B': return 'bg-purple-100 text-purple-800';
            case 'Class_K': return 'bg-blue-100 text-blue-800';
            case 'Class_NA': return 'bg-gray-100 text-gray-800';
            default: return 'bg-gray-100 text-gray-800';
        }
    };

    const handleOpenCreateModal = () => {
        setEditingUser(null);
        setForm({
            employee_id: '',
            name: '',
            department: 'システム部',
            role_class: 'Class_NA',
            email: '',
            password: '',
            password_confirmation: '',
        });
        setIsModalOpen(true);
    };

    const handleOpenEditModal = (targetUser) => {
        setEditingUser(targetUser);
        setForm({
            employee_id: targetUser.employee_id || '',
            name: targetUser.name,
            department: targetUser.department || 'システム部',
            role_class: targetUser.role_class || 'Class_NA',
            email: targetUser.email,
            password: '',
            password_confirmation: '',
        });
        setIsModalOpen(true);
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        if ((!editingUser || form.password) && form.password !== form.password_confirmation) {
            alert('パスワードと確認用パスワードが一致しません。');
            return;
        }

        const payload = {
            ...form,
            is_admin: form.department === 'システム部' ? 1 : 0,
        };

        if (editingUser) {
            axios.put(`/users/${editingUser.id}`, payload)
                .then(() => {
                    setIsModalOpen(false);
                    fetchUsers(filters, pagination.current_page);
                })
                .catch(error => alert('更新に失敗しました: ' + (error.response?.data?.message || '')));
        } else {
            axios.post('/users', payload)
                .then(() => {
                    setIsModalOpen(false);
                    fetchUsers(filters, 1);
                })
                .catch(error => alert('登録に失敗しました: ' + (error.response?.data?.message || '')));
        }
    };

    const handleDelete = (id) => {
        if (!confirm('このユーザーを削除してもよろしいですか？')) return;
        axios.delete(`/users/${id}`)
            .then(() => fetchUsers(filters, pagination.current_page))
            .catch(error => alert('削除に失敗しました: ' + (error.response?.data?.message || '')));
    };

    return (
        <div className="p-6 max-w-7xl mx-auto">
            <Head title="ユーザー管理" />
            <nav className="bg-white shadow mb-6 px-6 py-4 flex justify-between items-center rounded-lg">
                <div className="flex space-x-4 items-center">
                    <a
                        href="http://18.182.179.224/dashboard"
                        className="inline-flex items-center text-sm font-medium text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1.5 rounded-md transition mr-4"
                    >
                        &larr; ポータルサイトへ戻る
                    </a>
                    <a href={route('dashboard')} className="text-gray-700 hover:text-blue-600 font-medium">備品管理トップページ</a>
                    <a href={route('catalog')} className="text-gray-700 hover:text-blue-600 font-medium">備品カタログ</a>
                    <a href={route('order-form')} className="text-gray-700 hover:text-blue-600 font-medium">発注申請</a>
                    <a href={route('approvals')} className="text-gray-700 hover:text-blue-600 font-medium">申請・承認管理</a>
                    <a href={route('inventory')} className="text-gray-700 hover:text-blue-600 font-medium">在庫・マスター管理</a>
                </div>
                <div className="flex items-center space-x-4">
                    <span className="text-sm text-gray-700 font-medium">
                        {currentUser?.name || 'ゲスト'} さん（部署: {currentUser?.department || '未設定'} / 権限: {roleLabel}）
                    </span>
                    <button
                        onClick={handleLogout}
                        className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 text-sm font-medium"
                    >
                        ログオフ
                    </button>
                </div>
            </nav>

            <div className="flex justify-between items-center mb-6">
                <div>
                    <h1 className="text-2xl font-bold mb-1">ユーザー一覧</h1>
                    <p className="text-gray-600 text-sm">システムに登録されているユーザーの確認・追加・編集を行います。</p>
                </div>
                <button
                    onClick={handleOpenCreateModal}
                    className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 text-sm font-medium"
                >
                    + 新規ユーザー登録
                </button>
            </div>

            {/* 検索バー（4項目） */}
            <div className="bg-white shadow rounded-lg p-4 mb-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">部署名</label>
                        <select
                            value={filters.department}
                            onChange={(e) => handleFilterChange('department', e.target.value)}
                            className="w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm bg-white"
                        >
                            <option value="">すべての部署</option>
                            <option value="システム部">システム部</option>
                            <option value="総務部">総務部</option>
                            <option value="営業部">営業部</option>
                            <option value="開発部">開発部</option>
                            <option value="製造部">製造部</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">社員番号</label>
                        <input
                            type="text"
                            value={filters.employee_id}
                            onChange={(e) => handleFilterChange('employee_id', e.target.value)}
                            placeholder="社員番号で検索..."
                            className="w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">氏名</label>
                        <input
                            type="text"
                            value={filters.name}
                            onChange={(e) => handleFilterChange('name', e.target.value)}
                            placeholder="氏名で検索..."
                            className="w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">職域</label>
                        <select
                            value={filters.role_class}
                            onChange={(e) => handleFilterChange('role_class', e.target.value)}
                            className="w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm bg-white"
                        >
                            <option value="">すべての職域</option>
                            <option value="Class_B">B級職（部長職以上）</option>
                            <option value="Class_K">K級職（係長職以上〜部長職未満）</option>
                            <option value="Class_NA">一般職</option>
                        </select>
                    </div>
                </div>
                <div className="mt-3 flex justify-end">
                    <button
                        type="button"
                        onClick={handleResetFilters}
                        className="text-xs text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded transition"
                    >
                        検索条件をリセット
                    </button>
                </div>
            </div>

            <div className="bg-white shadow rounded-lg overflow-hidden">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">社員番号</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">部署</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">名前</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">メールアドレス</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">職域</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">管理者権限</th>
                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">操作</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {users.length === 0 ? (
                            <tr>
                                <td colSpan="7" className="px-6 py-8 text-center text-sm text-gray-500">
                                    ユーザーがいません。
                                </td>
                            </tr>
                        ) : (
                            users.map(rowUser => (
                                <tr key={rowUser.id}>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{rowUser.employee_id || '-'}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{rowUser.department || '-'}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{rowUser.name}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{rowUser.email}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                        <span className={`px-2 py-1 text-xs font-semibold rounded ${getRoleClassBadgeClass(rowUser.role_class)}`}>
                                            {getRoleClassLabel(rowUser.role_class)}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                        <span className={`px-2 py-1 text-xs font-semibold rounded ${rowUser.department === 'システム部' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                                            {rowUser.department === 'システム部' ? 'あり' : 'なし'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                                        <button
                                            onClick={() => handleOpenEditModal(rowUser)}
                                            className="text-indigo-600 hover:text-indigo-900 bg-indigo-50 px-3 py-1 rounded"
                                        >
                                            編集
                                        </button>
                                        <button
                                            onClick={() => handleDelete(rowUser.id)}
                                            className="text-red-600 hover:text-red-900 bg-red-50 px-3 py-1 rounded"
                                        >
                                            削除
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* ページネーション（<, 1, 2, 3, 4, 5, >） */}
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white shadow rounded-lg px-4 py-3">
                <div className="text-xs text-gray-600">
                    {pagination.total > 0
                        ? `全 ${pagination.total} 件中 ${pagination.from} 〜 ${pagination.to} 件を表示（${pagination.current_page} / ${pagination.last_page} ページ）`
                        : '全 0 件'}
                </div>

                <div className="inline-flex items-center space-x-1">
                    <button
                        type="button"
                        onClick={() => handlePageChange(pagination.current_page - 1)}
                        disabled={pagination.current_page <= 1}
                        aria-label="前のページ"
                        className={`px-3 py-1.5 text-sm font-medium rounded border transition ${
                            pagination.current_page <= 1
                                ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                        }`}
                    >
                        &lt;
                    </button>

                    {visiblePageNumbers.map((pageNum) => {
                        const isActive = pageNum === pagination.current_page;
                        return (
                            <button
                                key={pageNum}
                                type="button"
                                onClick={() => handlePageChange(pageNum)}
                                className={`px-3 py-1.5 text-sm font-medium rounded border transition ${
                                    isActive
                                        ? 'bg-blue-600 text-white border-blue-600'
                                        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                                }`}
                            >
                                {pageNum}
                            </button>
                        );
                    })}

                    <button
                        type="button"
                        onClick={() => handlePageChange(pagination.current_page + 1)}
                        disabled={pagination.current_page >= pagination.last_page}
                        aria-label="次のページ"
                        className={`px-3 py-1.5 text-sm font-medium rounded border transition ${
                            pagination.current_page >= pagination.last_page
                                ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                        }`}
                    >
                        &gt;
                    </button>
                </div>
            </div>

            {/* モーダルウィンドウ */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-lg p-6 max-w-md w-full shadow-xl">
                        <h2 className="text-xl font-bold mb-4">{editingUser ? 'ユーザー編集' : '新規ユーザー登録'}</h2>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">社員番号</label>
                                <input
                                    type="text"
                                    value={form.employee_id}
                                    onChange={e => setForm({ ...form, employee_id: e.target.value })}
                                    required
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">部署 (5部門)</label>
                                <select
                                    value={form.department}
                                    onChange={e => setForm({ ...form, department: e.target.value })}
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm"
                                >
                                    <option value="システム部">システム部（システム部門・管理者）</option>
                                    <option value="総務部">総務部（総務部門）</option>
                                    <option value="営業部">営業部（営業部門）</option>
                                    <option value="開発部">開発部（開発部門）</option>
                                    <option value="製造部">製造部（製造部門）</option>
                                </select>
                                <p className="text-xs text-gray-500 mt-1">
                                    ※システム部を選択すると管理者権限が自動付与されます。
                                </p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">名前</label>
                                <input
                                    type="text"
                                    value={form.name}
                                    onChange={e => setForm({ ...form, name: e.target.value })}
                                    required
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">職域</label>
                                <select
                                    value={form.role_class}
                                    onChange={e => setForm({ ...form, role_class: e.target.value })}
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm"
                                >
                                    <option value="Class_B">B級職（部長職以上）</option>
                                    <option value="Class_K">K級職（係長職以上〜部長職未満）</option>
                                    <option value="Class_NA">一般職</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">メールアドレス</label>
                                <input
                                    type="email"
                                    value={form.email}
                                    onChange={e => setForm({ ...form, email: e.target.value })}
                                    required
                                    autoComplete="username"
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">
                                    パスワード {editingUser && '(変更する場合のみ入力)'}
                                </label>
                                <input
                                    type="password"
                                    value={form.password}
                                    onChange={e => setForm({ ...form, password: e.target.value })}
                                    {...(!editingUser ? { required: true } : {})}
                                    placeholder={editingUser ? '変更しない場合は空欄' : ''}
                                    autoComplete="new-password"
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">
                                    パスワード（確認）
                                </label>
                                <input
                                    type="password"
                                    value={form.password_confirmation}
                                    onChange={e => setForm({ ...form, password_confirmation: e.target.value })}
                                    {...(!editingUser || form.password ? { required: true } : {})}
                                    placeholder={editingUser ? '変更しない場合は空欄' : ''}
                                    autoComplete="new-password"
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 text-sm"
                                />
                            </div>
                            <div className="flex justify-end space-x-3 mt-6">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="bg-gray-300 text-gray-700 px-4 py-2 rounded hover:bg-gray-400 text-sm font-medium"
                                >
                                    キャンセル
                                </button>
                                <button
                                    type="submit"
                                    className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 text-sm font-medium"
                                >
                                    {editingUser ? '更新する' : '登録する'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}