import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Head, router, usePage } from '@inertiajs/react';

export default function OrderForm() {
    const { auth } = usePage().props;
    const isAdmin = Number(auth?.user?.is_admin) === 1;
    const isGeneralAffairs = auth?.user?.department === '総務部';
    const canViewApprovals = isAdmin || isGeneralAffairs;

    const [categories, setCategories] = useState([]);
    const [items, setItems] = useState([]);
    const [drafts, setDrafts] = useState([]);
    const [draftId, setDraftId] = useState(null);
    const [selectedCategory, setSelectedCategory] = useState('');
    const [selectedItemId, setSelectedItemId] = useState('');
    const [quantity, setQuantity] = useState(1);
    const [purpose, setPurpose] = useState('');
    const [desiredDate, setDesiredDate] = useState('');

    const fetchData = () => {
        axios.get('/categories')
            .then(response => setCategories(response.data))
            .catch(error => console.error('Error fetching categories:', error));

        axios.get('/items')
            .then(response => setItems(response.data))
            .catch(error => console.error('Error fetching items:', error));

        axios.get('/orders/drafts')
            .then(response => setDrafts(response.data))
            .catch(error => console.error('Error fetching drafts:', error));
    };

    useEffect(() => {
        fetchData();
        const handlePageShow = (event) => {
            if (event.persisted) window.location.reload();
        };
        window.addEventListener('pageshow', handlePageShow);
        return () => window.removeEventListener('pageshow', handlePageShow);
    }, []);

    const filteredItems = selectedCategory
        ? items.filter(item => item.category_id === Number(selectedCategory))
        : [];

    const handleSubmit = (status = 'pending') => {
        if (!selectedItemId) {
            alert('申請する備品を選択してください。');
            return;
        }

        const payload = {
            item_id: selectedItemId,
            quantity: Number(quantity),
            purpose,
            desired_date: desiredDate,
            status,
            type: 'order'
        };

        const request = draftId
            ? axios.put(`/orders/${draftId}`, payload)
            : axios.post('/orders', payload);

        request
            .then(response => {
                const defaultMessage = status === 'draft' ? '下書きを保存しました。' : '備品要求申請を送信しました。';
                alert(response.data.message && response.data.message !== '下書きを更新しました。' ? response.data.message : defaultMessage);

                setDraftId(null);
                setSelectedCategory('');
                setSelectedItemId('');
                setQuantity(1);
                setPurpose('');
                setDesiredDate('');

                fetchData();

                if (status === 'pending') {
                    if (canViewApprovals) {
                        router.visit(route('approvals'));
                    } else {
                        router.visit(route('dashboard'));
                    }
                }
            })
            .catch(error => console.error('Error submitting order:', error));
    };

    const handleSelectDraft = (draft) => {
        setDraftId(draft.id);
        setSelectedCategory(draft.item?.category_id ? String(draft.item.category_id) : '');
        setSelectedItemId(String(draft.item_id));
        setQuantity(draft.quantity);
        setPurpose(draft.purpose);
        setDesiredDate(draft.desired_date || '');
    };

    const handleLogout = () => {
        router.post(route('logout'));
    };

    return (
        <div className="p-6 max-w-3xl mx-auto">
            <Head title="備品要求申請" />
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
                    {canViewApprovals && (
                        <a href={route('approvals')} className="text-gray-700 hover:text-blue-600 font-medium">申請承認管理</a>
                    )}
                    {isAdmin && (
                        <a href={route('users.index')} className="text-gray-700 hover:text-blue-600 font-medium">ユーザー一覧</a>
                    )}
                </div>
                <button
                    onClick={handleLogout}
                    className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 text-sm font-medium transition duration-150"
                >
                    ログオフ
                </button>
            </nav>

            {drafts.length > 0 && (
                <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg mb-6 shadow-sm">
                    <h2 className="text-md font-bold text-yellow-800 mb-2">保存された下書き一覧（クリックして読み込み）</h2>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                        {drafts.map(draft => (
                            <div
                                key={draft.id}
                                onClick={() => handleSelectDraft(draft)}
                                className={`bg-white p-3 rounded border cursor-pointer flex justify-between items-center text-sm transition ${draftId === draft.id ? 'border-blue-500 ring-2 ring-blue-200' : 'border-yellow-300 hover:bg-yellow-100'}`}
                            >
                                <div>
                                    <span className="font-semibold text-gray-800">{draft.item?.name || '不明な備品'}</span>
                                    <span className="text-gray-600 ml-2">（数量: {draft.quantity}）</span>
                                    <p className="text-xs text-gray-500 truncate max-w-md">目的: {draft.purpose}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs bg-yellow-200 text-yellow-800 px-2 py-1 rounded">読込</span>
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (confirm('この下書きを削除しますか？')) {
                                                axios.delete(`/orders/${draft.id}`)
                                                    .then(() => {
                                                        if (draftId === draft.id) setDraftId(null);
                                                        fetchData();
                                                    })
                                                    .catch(() => alert('削除に失敗しました。'));
                                            }
                                        }}
                                        className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded hover:bg-red-200 transition"
                                    >
                                        削除
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div className="bg-white p-6 shadow rounded-lg">
                <div className="mb-6">
                    <h1 className="text-2xl font-bold mb-4 text-gray-800">備品要求申請</h1>
                    {draftId && (
                        <div className="mb-2 inline-block bg-blue-100 text-blue-800 text-xs px-2.5 py-1 rounded font-medium">
                            下書きを編集中（保存または申請すると更新されます）
                        </div>
                    )}
                    <p className="text-sm text-gray-600 leading-relaxed">
                        このページは、備品要求申請を行うためのものです。必要な情報を入力して申請を送信してください。<br />
                        下書き保存を行うと、上部に下書き一覧として表示され、クリックして再編集・申請することができます。
                    </p>
                </div>

                <div className="mb-4">
                    <label className="block text-gray-700 font-medium mb-1 text-sm">カテゴリ選択</label>
                    <select
                        value={selectedCategory}
                        onChange={(e) => {
                            setSelectedCategory(e.target.value);
                            setSelectedItemId('');
                        }}
                        className="border border-gray-300 p-2.5 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="">カテゴリを選んでください</option>
                        {categories.map(cat => (
                            <option key={cat.id} value={cat.id}>{cat.name}</option>
                        ))}
                    </select>
                </div>

                <div className="mb-4">
                    <label className="block text-gray-700 font-medium mb-1 text-sm">備品名選択</label>
                    <select
                        value={selectedItemId}
                        onChange={(e) => setSelectedItemId(e.target.value)}
                        className="border border-gray-300 p-2.5 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={!selectedCategory}
                    >
                        <option value="">
                            {selectedCategory ? '備品を選んでください' : '先にカテゴリを選択してください'}
                        </option>
                        {filteredItems.map(item => (
                            <option key={item.id} value={item.id}>
                                {item.name} (型番: {item.model_number || 'なし'} / 現在庫: {item.stock_quantity})
                            </option>
                        ))}
                    </select>
                </div>

                <div className="mb-4">
                    <label className="block text-gray-700 font-medium mb-1 text-sm">数量</label>
                    <input
                        type="number"
                        min="1"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="border border-gray-300 p-2.5 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>

                <div className="mb-4">
                    <label className="block text-gray-700 font-medium mb-1 text-sm">利用目的</label>
                    <textarea
                        value={purpose}
                        onChange={(e) => setPurpose(e.target.value)}
                        className="border border-gray-300 p-2.5 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        rows="3"
                        placeholder="例：部署内の共有備品補充のため"
                    />
                </div>

                <div className="mb-6">
                    <label className="block text-gray-700 font-medium mb-1 text-sm">希望納期</label>
                    <input
                        type="date"
                        value={desiredDate}
                        onChange={(e) => setDesiredDate(e.target.value)}
                        className="border border-gray-300 p-2.5 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>

                <div className="flex gap-4">
                    <button
                        onClick={() => handleSubmit('draft')}
                        className="bg-gray-500 text-white px-6 py-2.5 rounded-lg hover:bg-gray-600 text-sm font-medium transition duration-150 shadow-sm"
                    >
                        {draftId ? '下書きを上書き保存' : '下書き保存'}
                    </button>
                    <button
                        onClick={() => handleSubmit('pending')}
                        className="bg-blue-600 text-white px-6 py-2.5 rounded-lg hover:bg-blue-700 text-sm font-medium transition duration-150 shadow-sm"
                    >
                        申請する
                    </button>
                </div>
            </div>
        </div>
    );
}