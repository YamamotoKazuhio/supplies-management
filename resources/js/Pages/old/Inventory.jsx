import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Head, usePage, router } from '@inertiajs/react';

export default function Inventory() {
    const { auth } = usePage().props;
    const isAdmin = auth?.user?.role === 'admin';

    const [items, setItems] = useState([]);
    const [categories, setCategories] = useState([]);
    const [showModal, setShowModal] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [currentId, setCurrentId] = useState(null);
    const [importFile, setImportFile] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        category_id: '',
        model_number: '',
        price: '',
        stock_quantity: 0,
        safety_stock: 0,
        supplier: '',
    });

    const fetchItems = () => {
        axios.get('/items')
            .then(response => setItems(response.data))
            .catch(error => console.error('Error fetching inventory:', error));
    };

    const fetchCategories = () => {
        axios.get('/categories')
            .then(response => setCategories(response.data))
            .catch(error => console.error('Error fetching categories:', error));
    };

    useEffect(() => {
        fetchItems();
        fetchCategories();
        const handlePageShow = (event) => {
            if (event.persisted) window.location.reload();
        };
        window.addEventListener('pageshow', handlePageShow);
        return () => window.removeEventListener('pageshow', handlePageShow);
    }, []);

    const handleOpenCreate = () => {
        setIsEditMode(false);
        setCurrentId(null);
        setFormData({ name: '', category_id: '', model_number: '', price: '', stock_quantity: 0, safety_stock: 0, supplier: '' });
        setShowModal(true);
    };

    const handleOpenEdit = (item) => {
        setIsEditMode(true);
        setCurrentId(item.id);
        setFormData({
            name: item.name,
            category_id: item.category_id,
            model_number: item.model_number || '',
            price: item.price,
            stock_quantity: item.stock_quantity,
            safety_stock: item.safety_stock,
            supplier: item.supplier || '',
        });
        setShowModal(true);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (isEditMode) {
            axios.put(`/items/${currentId}`, formData)
                .then(() => {
                    setShowModal(false);
                    fetchItems();
                })
                .catch(error => console.error('Error updating item:', error));
        } else {
            axios.post('/items', formData)
                .then(() => {
                    setShowModal(false);
                    fetchItems();
                })
                .catch(error => console.error('Error creating item:', error));
        }
    };

    const handleDelete = (id) => {
        if (confirm('本当にこの備品を削除しますか？')) {
            axios.delete(`/items/${id}`)
                .then(() => fetchItems())
                .catch(error => console.error('Error deleting item:', error));
        }
    };

    const handleExport = () => {
        window.open(route('items.export'), '_blank');
    };

    const handleImportSubmit = (e) => {
        e.preventDefault();
        if (!importFile) {
            alert('インポートするCSVファイルを選択してください。');
            return;
        }

        const data = new FormData();
        data.append('file', importFile);

        axios.post('/items/import', data, {
            headers: { 'Content-Type': 'multipart/form-data' }
        })
        .then(() => {
            alert('CSVインポートが完了しました。');
            setImportFile(null);
            fetchItems();
        })
        .catch(error => {
            console.error('Error importing CSV:', error);
            alert('インポートに失敗しました。ファイル形式を確認してください。');
        });
    };

    const handleLogout = () => {
        router.post(route('logout'));
    };

    return (
        <div className="p-6 max-w-7xl mx-auto">
            <Head title="在庫・マスター管理" />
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
                </div>
                <button
                    onClick={handleLogout}
                    className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 text-sm font-medium"
                >
                    ログオフ
                </button>
            </nav>

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <h1 className="text-2xl font-bold">在庫・マスター管理</h1>
                
                {isAdmin && (
                    <div className="flex flex-wrap items-center gap-3">
                        <button onClick={handleExport} className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 text-sm font-medium">
                            CSVエクスポート
                        </button>

                        <form onSubmit={handleImportSubmit} className="flex items-center space-x-2 bg-white p-1.5 rounded shadow-sm border">
                            <input
                                type="file"
                                accept=".csv, .txt"
                                onChange={(e) => setImportFile(e.target.files[0])}
                                className="text-xs text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                            />
                            <button type="submit" className="bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700 text-xs font-medium">
                                インポート
                            </button>
                        </form>

                        <button onClick={handleOpenCreate} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 text-sm font-medium">
                            新規登録
                        </button>
                    </div>
                )}
            </div>

            <div className="bg-white shadow rounded-lg overflow-hidden">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">カテゴリ</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">備品名</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">型番</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">現在在庫数</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">安全在庫数</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">発注先</th>
                            {isAdmin && <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>}
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {items.map(item => (
                            <tr key={item.id} className={item.stock_quantity < item.safety_stock ? 'bg-red-50' : ''}>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{item.category?.name || '未分類'}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{item.name}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.model_number || '-'}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-bold">{item.stock_quantity}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.safety_stock}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.supplier || '-'}</td>
                                {isAdmin && (
                                    <td className="px-6 py-4 whitespace-nowrap space-x-2 text-sm">
                                        <button onClick={() => handleOpenEdit(item)} className="text-blue-600 hover:underline">編集・調整</button>
                                        <button onClick={() => handleDelete(item.id)} className="text-red-600 hover:underline">削除</button>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {showModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center">
                    <div className="bg-white p-6 rounded-lg w-full max-w-md">
                        <h2 className="text-xl font-bold mb-4">{isEditMode ? '備品編集・在庫調整' : '新規備品登録'}</h2>
                        <form onSubmit={handleSubmit}>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">備品名</label>
                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    className="border p-2 rounded w-full"
                                    required
                                />
                            </div>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">カテゴリ</label>
                                <select
                                    value={formData.category_id}
                                    onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                                    className="border p-2 rounded w-full"
                                    required
                                >
                                    <option value="">選択してください</option>
                                    {categories.map(cat => (
                                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">型番</label>
                                <input
                                    type="text"
                                    value={formData.model_number}
                                    onChange={(e) => setFormData({ ...formData, model_number: e.target.value })}
                                    className="border p-2 rounded w-full"
                                />
                            </div>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">定価</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={formData.price}
                                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                                    className="border p-2 rounded w-full"
                                    required
                                />
                            </div>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">現在在庫数</label>
                                <input
                                    type="number"
                                    value={formData.stock_quantity}
                                    onChange={(e) => setFormData({ ...formData, stock_quantity: e.target.value })}
                                    className="border p-2 rounded w-full"
                                    required
                                />
                            </div>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">安全在庫数</label>
                                <input
                                    type="number"
                                    value={formData.safety_stock}
                                    onChange={(e) => setFormData({ ...formData, safety_stock: e.target.value })}
                                    className="border p-2 rounded w-full"
                                    required
                                />
                            </div>
                            <div className="mb-4">
                                <label className="block text-sm font-medium">発注先</label>
                                <input
                                    type="text"
                                    value={formData.supplier}
                                    onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                                    className="border p-2 rounded w-full"
                                />
                            </div>
                            <div className="flex justify-end space-x-2">
                                <button type="button" onClick={() => setShowModal(false)} className="bg-gray-400 text-white px-4 py-2 rounded">
                                    キャンセル
                                </button>
                                <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded">
                                    {isEditMode ? '更新する' : '登録する'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}