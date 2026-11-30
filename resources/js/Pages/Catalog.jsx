import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { Head, router, usePage } from '@inertiajs/react';

export default function Catalog() {
    const { auth } = usePage().props;
    const user = auth?.user;
    const isAdmin = Number(user?.is_admin) === 1;
    const isGeneralAffairs = user?.department === '総務部';
    const userClass = user?.role_class || user?.role || '';
    const roleLabel = isAdmin ? '管理者' : (userClass || '一般');
    const canViewApprovals = isAdmin || isGeneralAffairs;
    const canManageStock = isAdmin || isGeneralAffairs;

    const manualUrl = canManageStock
        ? '/supplies-management/manuals/catalog_manual_admin_general_affairs.html'
        : '/supplies-management/manuals/catalog_manual_general_user.html';

    const [items, setItems] = useState([]);
    const [categories, setCategories] = useState([]);
    const [drafts, setDrafts] = useState([]);

    // 検索条件（カテゴリプルダウン・備品名・型番）
    const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('');
    const [searchName, setSearchName] = useState('');
    const [searchModelNumber, setSearchModelNumber] = useState('');

    // ページネーション（1ページ10件）
    const [currentPage, setCurrentPage] = useState(1);
    const perPage = 10;

    // 備品要求申請モーダル用ステート
    const [showOrderModal, setShowOrderModal] = useState(false);
    const [draftId, setDraftId] = useState(null);
    const [selectedItem, setSelectedItem] = useState(null);
    const [quantity, setQuantity] = useState(1);
    const [purpose, setPurpose] = useState('');
    const [desiredDate, setDesiredDate] = useState('');

    // 在庫・マスター管理モーダル用ステート
    const [showMasterModal, setShowMasterModal] = useState(false);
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

    const fetchAllData = () => {
        axios.get('/items')
            .then(response => setItems(response.data || []))
            .catch(error => console.error('Error fetching items:', error));

        axios.get('/categories')
            .then(response => setCategories(response.data || []))
            .catch(error => console.error('Error fetching categories:', error));

        axios.get('/orders/drafts')
            .then(response => setDrafts(response.data || []))
            .catch(error => console.error('Error fetching drafts:', error));
    };

    useEffect(() => {
        fetchAllData();
        const handlePageShow = (event) => {
            if (event.persisted) window.location.reload();
        };
        window.addEventListener('pageshow', handlePageShow);
        return () => window.removeEventListener('pageshow', handlePageShow);
    }, []);

    useEffect(() => {
        setCurrentPage(1);
    }, [selectedCategoryFilter, searchName, searchModelNumber]);

    const getPendingTotal = (item) => Number(item?.pending_quantity ?? item?.pending_total ?? 0);
    const getRequestTotal = (item) => Number(item?.requested_quantity ?? item?.request_total ?? item?.pending_quantity ?? 0);

    const handleOpenOrderModalForItem = (item) => {
        setDraftId(null);
        setSelectedItem(item);
        setQuantity(1);
        setPurpose('');
        setDesiredDate('');
        setShowOrderModal(true);
    };

    const handleSelectDraft = (draft) => {
        const matchedItem = items.find(i => Number(i.id) === Number(draft.item_id)) || draft.item || null;
        setDraftId(draft.id);
        setSelectedItem(matchedItem);
        setQuantity(draft.quantity);
        setPurpose(draft.purpose || '');
        setDesiredDate(draft.desired_date || '');
        setShowOrderModal(true);
    };

    const handleDeleteDraft = (e, id) => {
        e.stopPropagation();
        if (!confirm('この下書きを削除しますか？')) return;

        axios.delete(`/orders/${id}`)
            .then(() => {
                if (draftId === id) {
                    setDraftId(null);
                    setShowOrderModal(false);
                }
                fetchAllData();
            })
            .catch(() => alert('下書きの削除に失敗しました。'));
    };

    // モーダル内の在庫・承認待ち総数に基づく要求可否判定
    const currentStockQty = Number(selectedItem?.stock_quantity ?? 0);
    const currentPendingQty = getPendingTotal(selectedItem);
    const fulfillableQty = Math.max(0, currentStockQty - currentPendingQty);
    const requestedQtyNum = Number(quantity || 0);
    const cannotFulfillRequest = selectedItem
        ? (requestedQtyNum < 1 || requestedQtyNum > fulfillableQty)
        : false;

    const handleOrderSubmit = (status = 'pending') => {
        if (!selectedItem?.id) {
            alert('申請する備品を選択してください。');
            return;
        }

        if (status === 'pending') {
            if (requestedQtyNum > fulfillableQty) {
                alert('現在在庫数および承認待ち総数を踏まえると、ご指定の数量の要求には応じられません。数量を調整するか、下書き保存をご利用ください。');
                return;
            }
            if (!purpose.trim()) {
                alert('利用目的を入力してください。');
                return;
            }
            if (!desiredDate) {
                alert('希望納期を選択してください。');
                return;
            }
        }

        const payload = {
            item_id: selectedItem.id,
            quantity: Number(quantity),
            purpose,
            desired_date: desiredDate,
            status,
            type: 'catalog',
        };

        const request = draftId
            ? axios.put(`/orders/${draftId}`, payload)
            : axios.post('/orders', payload);

        request
            .then((response) => {
                const defaultMessage = status === 'draft'
                    ? '下書きを保存しました。'
                    : '備品要求申請を送信しました。';
                alert(response.data?.message || defaultMessage);

                setShowOrderModal(false);
                setDraftId(null);
                fetchAllData();

                if (status === 'pending') {
                    if (canViewApprovals) {
                        router.visit(route('approvals'));
                    } else {
                        router.visit(route('dashboard'));
                    }
                }
            })
            .catch((error) => {
                console.error('Error submitting order:', error);
                alert('送信に失敗しました。入力内容を確認してください。');
            });
    };

    // 発注操作（is_admin=1 または 総務部）
    const handleDirectOrder = (item) => {
        const inputQty = prompt(`「${item.name}」の発注数量を入力してください（現在庫: ${item.stock_quantity}）`, '1');
        if (inputQty === null) return;

        const qty = Number(inputQty);
        if (!Number.isInteger(qty) || qty < 1) {
            alert('1以上の整数を入力してください。');
            return;
        }

        axios.post('/orders', {
            item_id: item.id,
            quantity: qty,
            purpose: '在庫補充・発注処理',
            desired_date: new Date().toISOString().slice(0, 10),
            status: 'pending',
            type: 'order',
        })
            .then(() => {
                alert(`「${item.name}」（数量: ${qty}）の発注を登録しました。`);
                fetchAllData();
            })
            .catch((error) => {
                console.error('Error creating order:', error);
                alert('発注処理に失敗しました。');
            });
    };

    // 在庫・マスター管理操作
    const handleOpenCreateMaster = () => {
        setIsEditMode(false);
        setCurrentId(null);
        setFormData({
            name: '',
            category_id: '',
            model_number: '',
            price: '',
            stock_quantity: 0,
            safety_stock: 0,
            supplier: '',
        });
        setShowMasterModal(true);
    };

    const handleOpenEditMaster = (item) => {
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
        setShowMasterModal(true);
    };

    const handleMasterSubmit = (e) => {
        e.preventDefault();
        if (isEditMode) {
            axios.put(`/items/${currentId}`, formData)
                .then(() => {
                    setShowMasterModal(false);
                    fetchAllData();
                })
                .catch(error => console.error('Error updating item:', error));
        } else {
            axios.post('/items', formData)
                .then(() => {
                    setShowMasterModal(false);
                    fetchAllData();
                })
                .catch(error => console.error('Error creating item:', error));
        }
    };

    const handleDeleteItem = (id) => {
        if (!isAdmin) return;
        if (confirm('本当にこの備品を削除しますか？')) {
            axios.delete(`/items/${id}`)
                .then(() => fetchAllData())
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
                fetchAllData();
            })
            .catch(error => {
                console.error('Error importing CSV:', error);
                alert('インポートに失敗しました。ファイル形式を確認してください。');
            });
    };

    const handleResetFilters = () => {
        setSelectedCategoryFilter('');
        setSearchName('');
        setSearchModelNumber('');
        setCurrentPage(1);
    };

    const handleLogout = () => {
        router.post(route('logout'));
    };

    const filteredItems = useMemo(() => {
        const nameKeyword = searchName.trim().toLowerCase();
        const modelKeyword = searchModelNumber.trim().toLowerCase();

        return items.filter(item => {
            const matchesCategory = selectedCategoryFilter
                ? Number(item.category_id) === Number(selectedCategoryFilter)
                : true;

            const matchesName = nameKeyword
                ? (item.name || '').toLowerCase().includes(nameKeyword)
                : true;

            const matchesModel = modelKeyword
                ? (item.model_number || '').toLowerCase().includes(modelKeyword)
                : true;

            return matchesCategory && matchesName && matchesModel;
        });
    }, [items, selectedCategoryFilter, searchName, searchModelNumber]);

    const totalCount = filteredItems.length;
    const lastPage = Math.max(1, Math.ceil(totalCount / perPage));
    const safeCurrentPage = Math.min(currentPage, lastPage);
    const startIndex = (safeCurrentPage - 1) * perPage;
    const paginatedItems = filteredItems.slice(startIndex, startIndex + perPage);
    const fromCount = totalCount === 0 ? 0 : startIndex + 1;
    const toCount = Math.min(startIndex + perPage, totalCount);

    const visiblePageNumbers = useMemo(() => {
        const maxButtons = 5;
        if (lastPage <= maxButtons) {
            return Array.from({ length: lastPage }, (_, i) => i + 1);
        }
        let start = safeCurrentPage - Math.floor(maxButtons / 2);
        let end = start + maxButtons - 1;
        if (start < 1) {
            start = 1;
            end = maxButtons;
        }
        if (end > lastPage) {
            end = lastPage;
            start = Math.max(1, end - maxButtons + 1);
        }
        return Array.from({ length: end - start + 1 }, (_, i) => start + i);
    }, [safeCurrentPage, lastPage]);

    const showEllipsisEnd = visiblePageNumbers.length > 0
        && visiblePageNumbers[visiblePageNumbers.length - 1] < lastPage;

    const editButtonLabel = isAdmin ? '編集・在庫調整' : '編集・在庫確認';
    const columnCount = canManageStock ? 8 : 6;

    return (
        <div className="p-6 max-w-7xl mx-auto">
            <Head title="備品カタログ" />
            <nav className="bg-white shadow mb-6 px-6 py-4 flex justify-between items-center rounded-lg">
                <div className="flex space-x-4 items-center">
                    <a
                        href="http://18.182.179.224/dashboard"
                        className="inline-flex items-center text-sm font-medium text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1.5 rounded-md transition mr-4"
                    >
                        &larr; ポータルサイトへ戻る
                    </a>
                    <a href={route('dashboard')} className="text-gray-700 hover:text-blue-600 font-medium">備品管理トップページ</a>
                    {canViewApprovals && (
                        <a href={route('approvals')} className="text-gray-700 hover:text-blue-600 font-medium">申請承認管理</a>
                    )}
                    {isAdmin && (
                        <a href={route('users.index')} className="text-gray-700 hover:text-blue-600 font-medium">ユーザー一覧</a>
                    )}
                </div>
                <div className="flex items-center space-x-4">
                    <span className="text-sm text-gray-700 font-medium">
                        {user?.name || 'ゲスト'} さん（部署: {user?.department || '未設定'} / 権限: {roleLabel}）
                    </span>
                    <button
                        onClick={handleLogout}
                        className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 text-sm font-medium transition duration-150"
                    >
                        ログオフ
                    </button>
                </div>
            </nav>

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                    <h1 className="text-2xl font-bold mb-1 text-gray-800">備品カタログ</h1>
                    <p className="text-gray-600 text-sm">
                        {isAdmin
                            ? '備品の検索・申請および在庫・マスター管理が行えます。'
                            : isGeneralAffairs
                                ? '備品の検索・申請および在庫確認・発注が行えます。'
                                : '備品の検索および備品要求申請を行うことができます。'}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <a
                        href={manualUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-sky-600 text-white px-4 py-2 rounded hover:bg-sky-700 text-sm font-medium transition duration-150 inline-flex items-center"
                    >
                        ユーザーマニュアル
                    </a>

                    {canManageStock && (
                        <>
                            <button
                                onClick={handleExport}
                                className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 text-sm font-medium"
                            >
                                CSVエクスポート
                            </button>

                            <form onSubmit={handleImportSubmit} className="flex items-center space-x-2 bg-white p-1.5 rounded shadow-sm border">
                                <input
                                    type="file"
                                    accept=".csv, .txt"
                                    onChange={(e) => setImportFile(e.target.files[0])}
                                    className="text-xs text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                                />
                                <button
                                    type="submit"
                                    className="bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700 text-xs font-medium"
                                >
                                    インポート
                                </button>
                            </form>

                            {isAdmin && (
                                <button
                                    onClick={handleOpenCreateMaster}
                                    className="bg-indigo-600 text-white px-4 py-2 rounded hover:bg-indigo-700 text-sm font-medium"
                                >
                                    新規備品登録
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* 保存された下書き一覧 */}
            {drafts.length > 0 && (
                <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg mb-6 shadow-sm">
                    <h2 className="text-sm font-bold text-yellow-800 mb-2">
                        保存された下書き一覧（クリックして編集・申請）
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-44 overflow-y-auto">
                        {drafts.map(draft => (
                            <div
                                key={draft.id}
                                onClick={() => handleSelectDraft(draft)}
                                className={`bg-white p-3 rounded border cursor-pointer flex justify-between items-center text-sm transition ${
                                    draftId === draft.id ? 'border-blue-500 ring-2 ring-blue-200' : 'border-yellow-300 hover:bg-yellow-100'
                                }`}
                            >
                                <div className="min-w-0 pr-2">
                                    <span className="font-semibold text-gray-800">{draft.item?.name || '不明な備品'}</span>
                                    <span className="text-gray-600 ml-2">（数量: {draft.quantity}）</span>
                                    <p className="text-xs text-gray-500 truncate">目的: {draft.purpose || '未入力'}</p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-xs bg-yellow-200 text-yellow-800 px-2 py-1 rounded">編集</span>
                                    <button
                                        type="button"
                                        onClick={(e) => handleDeleteDraft(e, draft.id)}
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

            {/* 検索フィルター（カテゴリ・備品名・型番） */}
            <div className="bg-white p-4 shadow rounded-lg mb-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">カテゴリ</label>
                        <select
                            value={selectedCategoryFilter}
                            onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                            className="border border-gray-300 p-2 rounded-lg text-sm w-full bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                            <option value="">すべてのカテゴリ</option>
                            {categories.map(cat => (
                                <option key={cat.id} value={cat.id}>{cat.name}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">備品名</label>
                        <input
                            type="text"
                            placeholder="備品名で検索..."
                            value={searchName}
                            onChange={(e) => setSearchName(e.target.value)}
                            className="border border-gray-300 p-2 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">型番</label>
                        <input
                            type="text"
                            placeholder="型番で検索..."
                            value={searchModelNumber}
                            onChange={(e) => setSearchModelNumber(e.target.value)}
                            className="border border-gray-300 p-2 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                    <div className="text-xs text-gray-500">
                        全 {items.length} 件中 <span className="font-semibold text-gray-800">{totalCount}</span> 件が一致
                    </div>
                    <button
                        type="button"
                        onClick={handleResetFilters}
                        className="text-xs text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded transition"
                    >
                        検索条件をリセット
                    </button>
                </div>
            </div>

            {/* 備品一覧テーブル */}
            <div className="bg-white shadow rounded-lg overflow-hidden border border-gray-100">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        {canManageStock ? (
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">カテゴリ</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">備品名</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">型番</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">現在在庫数</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">承認待ち総数</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">安全在庫数</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">発注先</th>
                                <th className="px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">操作</th>
                            </tr>
                        ) : (
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">カテゴリ</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">備品名</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">型番</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">現在在庫数</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">申請総数</th>
                                <th className="px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">操作</th>
                            </tr>
                        )}
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {paginatedItems.length === 0 ? (
                            <tr>
                                <td colSpan={columnCount} className="px-6 py-8 text-center text-sm text-gray-500">
                                    該当する備品が見つかりませんでした。
                                </td>
                            </tr>
                        ) : (
                            paginatedItems.map(item => {
                                const pendingTotal = getPendingTotal(item);
                                const requestTotal = getRequestTotal(item);

                                return (
                                    <tr
                                        key={item.id}
                                        className={`hover:bg-gray-50 transition duration-150 ${canManageStock && item.stock_quantity < item.safety_stock ? 'bg-red-50' : ''}`}
                                    >
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                                            <span className="bg-gray-100 text-gray-800 px-2.5 py-1 rounded-md text-xs font-medium">
                                                {item.category?.name || '未分類'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">{item.name}</td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-mono">{item.model_number || '-'}</td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                                            <span className={`font-bold ${item.stock_quantity <= 0 ? 'text-red-600' : 'text-gray-800'}`}>
                                                {item.stock_quantity}
                                            </span>
                                        </td>

                                        {canManageStock ? (
                                            <>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-amber-700">
                                                    {pendingTotal}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {item.safety_stock}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {item.supplier || '-'}
                                                </td>
                                            </>
                                        ) : (
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-blue-700">
                                                {requestTotal}
                                            </td>
                                        )}

                                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm space-x-2">
                                            <button
                                                onClick={() => handleOpenOrderModalForItem(item)}
                                                className="bg-blue-600 text-white px-3.5 py-1.5 rounded-md hover:bg-blue-700 text-xs font-medium transition duration-150 shadow-sm"
                                            >
                                                申請する
                                            </button>

                                            {canManageStock && (
                                                <button
                                                    onClick={() => handleOpenEditMaster(item)}
                                                    className="bg-indigo-50 text-indigo-700 px-2.5 py-1.5 rounded-md hover:bg-indigo-100 text-xs font-medium transition duration-150"
                                                >
                                                    {editButtonLabel}
                                                </button>
                                            )}

                                            {canManageStock && (
                                                <button
                                                    onClick={() => handleDirectOrder(item)}
                                                    className="bg-emerald-50 text-emerald-700 px-2.5 py-1.5 rounded-md hover:bg-emerald-100 text-xs font-medium transition duration-150"
                                                >
                                                    発注
                                                </button>
                                            )}

                                            {isAdmin && (
                                                <button
                                                    onClick={() => handleDeleteItem(item.id)}
                                                    className="bg-red-50 text-red-700 px-2.5 py-1.5 rounded-md hover:bg-red-100 text-xs font-medium transition duration-150"
                                                >
                                                    削除
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* ページネーション（<, 1, 2, 3, ..., >） */}
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white shadow rounded-lg px-4 py-3">
                <div className="text-xs text-gray-600">
                    {totalCount > 0
                        ? `全 ${totalCount} 件中 ${fromCount} 〜 ${toCount} 件を表示（${safeCurrentPage} / ${lastPage} ページ）`
                        : '全 0 件'}
                </div>

                <div className="inline-flex items-center space-x-1">
                    <button
                        type="button"
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={safeCurrentPage <= 1}
                        aria-label="前のページ"
                        className={`px-3 py-1.5 text-sm font-medium rounded border transition ${
                            safeCurrentPage <= 1
                                ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                        }`}
                    >
                        &lt;
                    </button>

                    {visiblePageNumbers.map((pageNum) => {
                        const isActive = pageNum === safeCurrentPage;
                        return (
                            <button
                                key={pageNum}
                                type="button"
                                onClick={() => setCurrentPage(pageNum)}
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

                    {showEllipsisEnd && (
                        <span className="px-2 py-1.5 text-sm text-gray-500 select-none">…</span>
                    )}

                    <button
                        type="button"
                        onClick={() => setCurrentPage(prev => Math.min(lastPage, prev + 1))}
                        disabled={safeCurrentPage >= lastPage}
                        aria-label="次のページ"
                        className={`px-3 py-1.5 text-sm font-medium rounded border transition ${
                            safeCurrentPage >= lastPage
                                ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                        }`}
                    >
                        &gt;
                    </button>
                </div>
            </div>

            {/* 備品要求申請モーダル */}
            {showOrderModal && selectedItem && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white p-6 rounded-xl w-full max-w-md shadow-2xl transform transition-all">
                        <div className="flex justify-between items-center mb-1">
                            <h2 className="text-xl font-bold text-gray-800">備品要求申請</h2>
                            {draftId && (
                                <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-1 rounded font-medium">
                                    下書き編集中
                                </span>
                            )}
                        </div>
                        <p className="text-sm text-blue-600 font-medium mb-2">
                            {selectedItem.name}（型番: {selectedItem.model_number || '-'}）
                        </p>
                        <div className="bg-gray-50 border border-gray-200 rounded-lg p-2.5 mb-4 text-xs text-gray-700 flex justify-between">
                            <span>現在在庫数: <strong>{currentStockQty}</strong></span>
                            <span>承認待ち総数: <strong>{currentPendingQty}</strong></span>
                            <span>要求可能目安: <strong className="text-blue-700">{fulfillableQty}</strong></span>
                        </div>

                        <div className="mb-4">
                            <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">数量</label>
                            <input
                                type="number"
                                min="1"
                                value={quantity}
                                onChange={(e) => setQuantity(e.target.value)}
                                className="border border-gray-300 p-2.5 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            {requestedQtyNum > fulfillableQty && (
                                <p className="mt-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-md p-2.5 font-medium">
                                    現在在庫数（{currentStockQty}）および承認待ち総数（{currentPendingQty}）を踏まえると、要求数量（{requestedQtyNum}）には応じられません。数量を減らすか、「下書き保存」をご利用ください。
                                </p>
                            )}
                        </div>

                        <div className="mb-4">
                            <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">利用目的</label>
                            <textarea
                                value={purpose}
                                onChange={(e) => setPurpose(e.target.value)}
                                className="border border-gray-300 p-2.5 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                rows="3"
                                placeholder="例：部署内の共有消耗品のため"
                            />
                        </div>

                        <div className="mb-6">
                            <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">希望納期</label>
                            <input
                                type="date"
                                value={desiredDate}
                                onChange={(e) => setDesiredDate(e.target.value)}
                                className="border border-gray-300 p-2.5 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>

                        <div className="flex justify-between items-center gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setShowOrderModal(false);
                                    setDraftId(null);
                                }}
                                className="bg-gray-200 text-gray-700 px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-gray-300 transition duration-150"
                            >
                                キャンセル
                            </button>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleOrderSubmit('draft')}
                                    className="bg-gray-600 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-gray-700 transition duration-150 shadow-sm"
                                >
                                    {draftId ? '下書き更新' : '下書き保存'}
                                </button>
                                <button
                                    type="button"
                                    disabled={cannotFulfillRequest}
                                    onClick={() => handleOrderSubmit('pending')}
                                    className={`px-4 py-2 rounded-lg text-sm font-medium transition duration-150 shadow-sm ${
                                        cannotFulfillRequest
                                            ? 'bg-blue-300 text-white cursor-not-allowed'
                                            : 'bg-blue-600 text-white hover:bg-blue-700'
                                    }`}
                                >
                                    申請する
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* 備品マスター登録・編集モーダル */}
            {canManageStock && showMasterModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white p-6 rounded-lg w-full max-w-md shadow-xl">
                        <h2 className="text-xl font-bold mb-4">
                            {isEditMode ? editButtonLabel : '新規備品登録'}
                        </h2>
                        <form onSubmit={handleMasterSubmit}>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">備品名</label>
                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    className="border p-2 rounded w-full text-sm"
                                    required
                                    disabled={!isAdmin}
                                />
                            </div>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">カテゴリ</label>
                                <select
                                    value={formData.category_id}
                                    onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                                    className="border p-2 rounded w-full text-sm"
                                    required
                                    disabled={!isAdmin}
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
                                    className="border p-2 rounded w-full text-sm"
                                    disabled={!isAdmin}
                                />
                            </div>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">定価</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={formData.price}
                                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                                    className="border p-2 rounded w-full text-sm"
                                    required
                                    disabled={!isAdmin}
                                />
                            </div>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">現在在庫数</label>
                                <input
                                    type="number"
                                    value={formData.stock_quantity}
                                    onChange={(e) => setFormData({ ...formData, stock_quantity: e.target.value })}
                                    className="border p-2 rounded w-full text-sm"
                                    required
                                    disabled={!isAdmin}
                                />
                            </div>
                            <div className="mb-3">
                                <label className="block text-sm font-medium">安全在庫数</label>
                                <input
                                    type="number"
                                    value={formData.safety_stock}
                                    onChange={(e) => setFormData({ ...formData, safety_stock: e.target.value })}
                                    className="border p-2 rounded w-full text-sm"
                                    required
                                    disabled={!isAdmin}
                                />
                            </div>
                            {isAdmin && (
                                <div className="mb-4">
                                    <label className="block text-sm font-medium">発注先</label>
                                    <input
                                        type="text"
                                        value={formData.supplier}
                                        onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                                        className="border p-2 rounded w-full text-sm"
                                    />
                                </div>
                            )}
                            <div className="flex justify-end space-x-2">
                                <button type="button" onClick={() => setShowMasterModal(false)} className="bg-gray-400 text-white px-4 py-2 rounded text-sm">
                                    閉じる
                                </button>
                                {isAdmin && (
                                    <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded text-sm">
                                        {isEditMode ? '更新する' : '登録する'}
                                    </button>
                                )}
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}