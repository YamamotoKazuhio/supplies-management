import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Head, router, usePage } from '@inertiajs/react';

export default function Approvals() {
    const { auth } = usePage().props;
    const user = auth?.user;

    const isAdmin = Number(user?.is_admin) === 1;
    const isGeneralAffairs = user?.department === '総務部';
    const userClass = user?.role_class || user?.role || '';

    const roleLabel = isAdmin
        ? '管理者'
        : (userClass || '一般');

    const manualUrl = '/supplies-management/manuals/approvals_manual_admin.html';

    // 備品要求申請承認：is_admin=1、または is_admin=0 かつ 総務部
    const canApproveSupplyRequest = isAdmin || (!isAdmin && isGeneralAffairs);

    // 発注申請承認：is_admin=1、または is_admin=0 かつ 総務部 かつ Class_B または Class_K
    const canApprovePurchaseOrder =
        isAdmin ||
        (!isAdmin && isGeneralAffairs && (userClass === 'Class_B' || userClass === 'Class_K'));

    const [orders, setOrders] = useState([]);
    const [activeTab, setActiveTab] = useState('supply_request');

    const fetchOrders = () => {
        axios.get('/orders')
            .then(response => setOrders(response.data || []))
            .catch(error => console.error('Error fetching orders:', error));
    };

    useEffect(() => {
        fetchOrders();
        const handlePageShow = (event) => {
            if (event.persisted) window.location.reload();
        };
        window.addEventListener('pageshow', handlePageShow);
        return () => window.removeEventListener('pageshow', handlePageShow);
    }, []);

    // 発注申請承認タブが見られないユーザーの場合は備品要求申請承認タブへ戻す
    useEffect(() => {
        if (activeTab === 'purchase_order' && !canApprovePurchaseOrder) {
            setActiveTab('supply_request');
        }
    }, [activeTab, canApprovePurchaseOrder]);

    const handleStatusUpdate = (id, status) => {
        const nowIso = new Date().toISOString();
        const payload = { status };
        if (status === 'approved') payload.approved_at = nowIso;
        if (status === 'rejected') payload.rejected_at = nowIso;

        axios.patch(`/orders/${id}/status`, payload)
            .then(() => fetchOrders())
            .catch(error => console.error('Error updating status:', error));
    };

    const handleLogout = () => {
        router.post(route('logout'));
    };

    const parseDateSafe = (dateValue) => {
        if (!dateValue) return null;
        if (dateValue instanceof Date) {
            return Number.isNaN(dateValue.getTime()) ? null : dateValue;
        }
        const str = String(dateValue).trim();
        const dateOnlyMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
        if (dateOnlyMatch) {
            const year = Number(dateOnlyMatch[1]);
            const month = Number(dateOnlyMatch[2]) - 1;
            const day = Number(dateOnlyMatch[3]);
            const d = new Date(year, month, day, 0, 0, 0, 0);
            return Number.isNaN(d.getTime()) ? null : d;
        }
        const d = new Date(str);
        return Number.isNaN(d.getTime()) ? null : d;
    };

    const formatDate = (dateValue) => {
        if (!dateValue) return '-';
        const str = String(dateValue).trim();
        const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
        if (match) return match[1];
        const parsed = parseDateSafe(str);
        if (!parsed) return str;
        const yyyy = parsed.getFullYear();
        const mm = String(parsed.getMonth() + 1).padStart(2, '0');
        const dd = String(parsed.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    };

    // 「承認済み」「却下」となった月の翌々月1日（00:00:00）以降に非表示とする判定
    const isVisibleByStatusRetention = (order, nowDate = new Date()) => {
        if (order.status !== 'approved' && order.status !== 'rejected') {
            return true;
        }

        const rawStatusDate =
            order.status === 'approved'
                ? (order.approved_at || order.status_updated_at || order.updated_at || order.created_at)
                : (order.rejected_at || order.status_updated_at || order.updated_at || order.created_at);

        const statusDate = parseDateSafe(rawStatusDate);
        if (!statusDate) return true;

        // 翌々月1日 00:00:00 を算出（例: 2026-11-24 -> 翌々月は 2027-01-01 00:00:00）
        const hideFromDate = new Date(
            statusDate.getFullYear(),
            statusDate.getMonth() + 2,
            1,
            0,
            0,
            0,
            0
        );

        return nowDate.getTime() < hideFromDate.getTime();
    };

    const getStatusLabel = (status) => {
        switch (status) {
            case 'draft': return '下書き';
            case 'pending': return '承認待ち';
            case 'approved': return '承認済み';
            case 'processing': return '発注処理中';
            case 'ordered': return '発注済み';
            case 'delivered': return '納入済み';
            case 'completed': return '完了';
            case 'rejected': return '却下';
            default: return status;
        }
    };

    // 翌々月非表示ルールを適用した一覧
    const visibleOrders = orders.filter(order => isVisibleByStatusRetention(order));

    // 備品要求申請（カタログ・要求申請由来）と発注申請（type === 'order'）に分類
    const supplyRequestOrders = visibleOrders.filter(order => order.type !== 'order');
    const purchaseOrderOrders = visibleOrders.filter(order => order.type === 'order');

    const currentTabKey =
        activeTab === 'purchase_order' && canApprovePurchaseOrder
            ? 'purchase_order'
            : 'supply_request';

    const currentOrders =
        currentTabKey === 'purchase_order'
            ? purchaseOrderOrders
            : supplyRequestOrders;

    const canApproveCurrentTab =
        currentTabKey === 'purchase_order'
            ? canApprovePurchaseOrder
            : canApproveSupplyRequest;

    const escapeCsvField = (value) => {
        const str = value === null || value === undefined ? '' : String(value);
        const escaped = str.replace(/"/g, '""');
        return `"${escaped}"`;
    };

    const handleExportCsv = () => {
        const isPurchaseTab = currentTabKey === 'purchase_order';
        const filePrefix = isPurchaseTab ? 'purchase_order_approvals' : 'supply_request_approvals';

        const headers = [
            '申請日',
            '希望納期',
            '申請者氏名',
            '申請者所属部署',
            '備品名／内容',
            '数量',
            '利用目的',
            'ステータス',
        ];

        const rows = currentOrders.map(order => [
            formatDate(order.created_at),
            formatDate(order.desired_date),
            order.user?.name || '-',
            order.user?.department || '-',
            order.item?.name || order.item_name || '自由入力申請',
            order.quantity ?? '',
            order.purpose || '-',
            getStatusLabel(order.status),
        ]);

        const csvBody = [
            headers.map(escapeCsvField).join(','),
            ...rows.map(row => row.map(escapeCsvField).join(',')),
        ].join('\r\n');

        const bom = '\uFEFF';
        const blob = new Blob([bom + csvBody], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);

        const now = new Date();
        const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `${filePrefix}_${stamp}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
    };

    const exportButtonLabel =
        currentTabKey === 'purchase_order'
            ? '発注申請承認CSVエクスポート'
            : '備品要求申請承認CSVエクスポート';

    return (
        <div className="p-6 max-w-7xl mx-auto">
            <Head title="申請承認管理" />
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
                        className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 text-sm font-medium"
                    >
                        ログオフ
                    </button>
                </div>
            </nav>

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                    <h1 className="text-2xl font-bold mb-2">申請承認管理</h1>
                    <p className="text-gray-600 text-sm">
                        申請された内容を確認し、承認または却下の処理を行ってください。
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        className="bg-emerald-600 text-white px-4 py-2 rounded hover:bg-emerald-700 text-sm font-medium transition duration-150 inline-flex items-center"
                    >
                        {exportButtonLabel}
                    </button>
                    <a
                        href={manualUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-sky-600 text-white px-4 py-2 rounded hover:bg-sky-700 text-sm font-medium transition duration-150 inline-flex items-center"
                    >
                        管理者マニュアル
                    </a>
                </div>
            </div>

            <div className="flex border-b border-gray-200 mb-6">
                {canApproveSupplyRequest && (
                    <button
                        type="button"
                        onClick={() => setActiveTab('supply_request')}
                        className={`py-2 px-4 font-medium text-sm border-b-2 focus:outline-none transition-colors ${
                            currentTabKey === 'supply_request'
                                ? 'border-blue-600 text-blue-600'
                                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                        }`}
                    >
                        備品要求申請承認 ({supplyRequestOrders.length})
                    </button>
                )}

                {canApprovePurchaseOrder && (
                    <button
                        type="button"
                        onClick={() => setActiveTab('purchase_order')}
                        className={`py-2 px-4 font-medium text-sm border-b-2 focus:outline-none transition-colors ${
                            currentTabKey === 'purchase_order'
                                ? 'border-blue-600 text-blue-600'
                                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                        }`}
                    >
                        発注申請承認 ({purchaseOrderOrders.length})
                    </button>
                )}
            </div>

            <div className="bg-white shadow rounded-lg overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">申請日</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">希望納期</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">申請者氏名</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">申請者所属部署</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">備品名／内容</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">数量</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">利用目的</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">ステータス</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {currentOrders.length === 0 ? (
                            <tr>
                                <td colSpan="9" className="px-6 py-8 text-center text-sm text-gray-500">
                                    該当する申請はありません。
                                </td>
                            </tr>
                        ) : (
                            currentOrders.map(order => (
                                <tr key={order.id}>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{formatDate(order.created_at)}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{formatDate(order.desired_date)}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{order.user?.name || '-'}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{order.user?.department || '-'}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{order.item?.name || order.item_name || '自由入力申請'}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{order.quantity}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{order.purpose || '-'}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                                            order.status === 'approved' ? 'bg-green-100 text-green-800' :
                                            order.status === 'processing' ? 'bg-blue-100 text-blue-800' :
                                            order.status === 'ordered' ? 'bg-indigo-100 text-indigo-800' :
                                            order.status === 'delivered' ? 'bg-purple-100 text-purple-800' :
                                            order.status === 'completed' ? 'bg-teal-100 text-teal-800' :
                                            order.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'
                                        }`}>
                                            {getStatusLabel(order.status)}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm space-x-2">
                                        {canApproveCurrentTab && (
                                            <>
                                                {order.status === 'pending' && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleStatusUpdate(order.id, 'approved')}
                                                            className="bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700 text-xs"
                                                        >
                                                            承認
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleStatusUpdate(order.id, 'rejected')}
                                                            className="bg-red-600 text-white px-3 py-1 rounded hover:bg-red-700 text-xs"
                                                        >
                                                            却下
                                                        </button>
                                                    </>
                                                )}
                                                {order.status === 'approved' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleStatusUpdate(order.id, 'processing')}
                                                        className="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 text-xs"
                                                    >
                                                        発注処理中にする
                                                    </button>
                                                )}
                                                {order.status === 'processing' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleStatusUpdate(order.id, 'ordered')}
                                                        className="bg-indigo-600 text-white px-3 py-1 rounded hover:bg-indigo-700 text-xs"
                                                    >
                                                        発注済みにする
                                                    </button>
                                                )}
                                                {order.status === 'ordered' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleStatusUpdate(order.id, 'delivered')}
                                                        className="bg-purple-600 text-white px-3 py-1 rounded hover:bg-purple-700 text-xs"
                                                    >
                                                        納入済みにする
                                                    </button>
                                                )}
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}