import axios from 'axios';
window.axios = axios;

window.axios.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest';

window.axios.defaults.withCredentials = true;

// サブディレクトリ（/supplies-management）での運用に伴うAPIのベースURL設定
window.axios.defaults.baseURL = '/supplies-management';