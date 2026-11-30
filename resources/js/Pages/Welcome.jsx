import React from 'react';
import { Head,　Link, usePage } from '@inertiajs/react';

export default function Welcome({ canLogin }) {
    const { auth } = usePage().props;

    return (
        <div className="min-h-screen bg-gray-100 flex flex-col justify-center items-center">
            <Head title="備品・消耗品発注管理システム" />
            <div className="bg-white p-8 shadow-lg rounded-lg text-center max-w-md w-full">
                <h1 className="text-3xl font-bold text-gray-800 mb-6">備品・消耗品発注管理システム</h1>
                
                {auth.user ? (
                    <Link
                        href="/dashboard"
                        className="inline-block bg-blue-600 text-white font-medium px-6 py-3 rounded-lg hover:bg-blue-700 transition"
                    >
                        ダッシュボードへ
                    </Link>
                ) : (
                    canLogin && (
                        <Link
                            href={route('login')}
                            className="inline-block bg-blue-600 text-white font-medium px-6 py-3 rounded-lg hover:bg-blue-700 transition"
                        >
                            ログインへ
                        </Link>
                    )
                )}
            </div>
        </div>
    );
}