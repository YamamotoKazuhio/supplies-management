import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Head, usePage } from '@inertiajs/react';

export default function Dashboard() {
    const { auth } = usePage().props;
    const user = auth?.user;

    const isAdmin = Number(user?.is_admin) === 1;
    const isGeneralAffairs = user?.department === '総務部';
    const canViewApprovals = isAdmin || isGeneralAffairs;

    const [summary, setSummary] = useState({ pendingOrders: [], lowStockItems: [] });

    const fetchDashboardData = () => {
        axios.get('/dashboard/data')
            .then(response => setSummary(response.data))
            .catch(error => console.error('Error fetching dashboard data:', error));
    };

    useEffect(() => {
        fetchDashboardData();
        const handlePageShow = (event) => {
            if (event.persisted) window.location.reload();
        };
        window.addEventListener('pageshow', handlePageShow);
        return () => window.removeEventListener('pageshow', handlePageShow);
    }, []);

    const handleReceiveOrder = (id) => {
        axios.patch(`/orders/${id}/status`, { status: 'completed' })
            .then(() => {
                setSummary(prevSummary => ({
                    ...prevSummary,
                    pendingOrders: prevSummary.pendingOrders.filter(order => order.id !== id)
                }));
            })
            .catch(error => console.error('Error updating status:', error));
    };

    const handleCancelOrder = (id) => {
        if (!confirm('この申請を取り消しますか？')) return;

        axios.delete(`/orders/${id}`)
            .then(() => {
                setSummary(prevSummary => ({
                    ...prevSummary,
                    pendingOrders: prevSummary.pendingOrders.filter(order => order.id !== id)
                }));
            })
            .catch(error => console.error('Error deleting order:', error));
    };

    const handleLogout = (e) => {
        e.preventDefault();
        if (confirm('ログオフしますか？')) {
            const tokenMeta = document.querySelector('meta[name="csrf-token"]');
            const csrfToken = tokenMeta ? tokenMeta.getAttribute('content') : '';

            if (window.history && window.history.replaceState) {
                window.history.replaceState(null, '', 'http://18.182.179.224/');
            }

            fetch(route('logout'), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                    'Accept': 'application/json',
                },
            }).finally(() => {
                window.location.href = 'http://18.182.179.224/';
            });
        }
    };

    const getStatusLabel = (status) => {
        switch (status) {
            case 'pending': return '承認待ち';
            case 'approved': return '承認済み';
            case 'processing': return '発注処理中';
            case 'ordered': return '発注済み';
            case 'delivered': return '受取待ち';
            case 'completed': return '完了';
            case 'rejected': return '差戻し';
            default: return status;
        }
    };

    const activeOrders = summary.pendingOrders.filter(order => order.status !== 'completed' && order.status !== 'draft');

    return (
        <div className="p-6 max-w-7xl mx-auto">
            <Head title="備品管理トップページ" />
            <nav className="bg-white shadow mb-6 px-6 py-4 flex justify-between items-center rounded-lg">
                <div className="flex space-x-4 items-center">
                    <a
                        href="http://18.182.179.224/dashboard"
                        className="inline-flex items-center text-sm font-medium text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1.5 rounded-md transition mr-4"
                    >
                        &larr; ポータルサイトへ戻る
                    </a>
                    <span className="text-sm text-gray-700 font-medium">
                        {user?.name} さん（部署: <span className="font-semibold text-gray-900">{user?.department || '未設定'}</span> / 権限: <span className="font-semibold text-indigo-600">{isAdmin ? '管理者' : '一般'}</span>）
                    </span>
                </div>
                <button
                    onClick={handleLogout}
                    className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 text-sm font-medium cursor-pointer"
                >
                    ログオフ
                </button>
            </nav>
            <h1 className="text-2xl font-bold mb-6">備品管理トップページ</h1>

            {/* メニュー一覧（備品要求申請・在庫マスター管理を備品カタログへ統合） */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                {/* 全ユーザー表示：備品カタログ */}
                <a href={route('catalog')} className="bg-white p-4 shadow rounded-lg hover:bg-gray-50 border-l-4 border-blue-500">
                    <h2 className="font-bold text-lg text-blue-600">備品カタログ</h2>
                    <p className="text-sm text-gray-600 mt-1">
                        {isAdmin ? '備品の検索・備品要求申請・在庫・マスター管理' : '備品の検索・備品要求申請を行う'}
                    </p>
                </a>

                {/* is_admin=1 または 総務部 に表示：申請承認管理 */}
                {canViewApprovals && (
                    <a href={route('approvals')} className="bg-white p-4 shadow rounded-lg hover:bg-gray-50 border-l-4 border-yellow-500">
                        <h2 className="font-bold text-lg text-yellow-600">申請承認管理</h2>
                        <p className="text-sm text-gray-600 mt-1">申請の確認・承認・差戻し</p>
                    </a>
                )}

                {/* is_admin=1 のみ表示：ユーザー一覧 */}
                {isAdmin && (
                    <a href={route('users.index')} className="bg-white p-4 shadow rounded-lg hover:bg-gray-50 border-l-4 border-indigo-500">
                        <h2 className="font-bold text-lg text-indigo-600">ユーザー一覧</h2>
                        <p className="text-sm text-gray-600 mt-1">登録ユーザーの確認・管理</p>
                    </a>
                )}
            </div>

            {/* サマリーセクション */}
            <div className={`grid grid-cols-1 ${canViewApprovals ? 'md:grid-cols-2' : 'md:grid-cols-1'} gap-6`}>
                {canViewApprovals && (
                    <div className="bg-white p-4 shadow rounded-lg">
                        <h2 className="text-lg font-semibold mb-2">要対応の申請・在庫アラート</h2>
                        <p className="text-gray-600 text-sm mb-3">安全在庫数を下回っているアイテムや承認待ちの件数を表示します。</p>
                        {summary.lowStockItems.length === 0 ? (
                            <p className="text-sm text-gray-500">安全在庫を下回っているアイテムはありません。</p>
                        ) : (
                            <ul className="divide-y divide-gray-200">
                                {summary.lowStockItems.map(item => (
                                    <li key={item.id} className="py-2 text-sm flex justify-between">
                                        <span className="font-medium">{item.name}</span>
                                        <span className="text-red-600 font-semibold">現在庫数 : {item.stock_quantity}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}

                <div className="bg-white p-4 shadow rounded-lg">
                    <h2 className="text-lg font-semibold mb-2">自身の申請状況サマリー</h2>
                    <p className="text-gray-600 text-sm mb-3">現在進行中の備品要求申請ステータス一覧を表示します。</p>
                    {activeOrders.length === 0 ? (
                        <p className="text-sm text-gray-500">現在進行中の申請はありません。</p>
                    ) : (
                        <ul className="divide-y divide-gray-200">
                            {activeOrders.map(order => (
                                <li key={order.id} className="py-2 text-sm flex justify-between items-center">
                                    <div>
                                        <span className="font-medium">{order.item?.name || order.item_name || '不明な備品'}</span> (数量: {order.quantity})
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <span className="text-blue-600 font-semibold text-xs bg-blue-50 px-2 py-1 rounded">
                                            {getStatusLabel(order.status)}
                                        </span>

                                        {order.status === 'delivered' && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleReceiveOrder(order.id);
                                                }}
                                                className="bg-green-600 text-white px-2.5 py-1 rounded hover:bg-green-700 text-xs font-medium cursor-pointer"
                                            >
                                                完了
                                            </button>
                                        )}

                                        {(order.status === 'pending' || order.status === 'rejected') && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleCancelOrder(order.id);
                                                }}
                                                className="bg-red-500 text-white px-2.5 py-1 rounded hover:bg-red-600 text-xs font-medium cursor-pointer"
                                            >
                                                取り消し
                                            </button>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
}