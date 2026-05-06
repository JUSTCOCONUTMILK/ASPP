let isLoginMode = true;
let barChart, pieChart;

const i18n = {
    en: { dashboard: "Dashboard", transactions: "Transactions", accounts: "Accounts", budgets: "Budgets", goals: "Goals", currency: "Currency Calc", total_balance: "Total Balance", income: "Total Income", expense: "Total Expenses", save: "Save", cancel: "Cancel", convert: "Convert" },
    ru: { dashboard: "Обзор", transactions: "Транзакции", accounts: "Счета", budgets: "Бюджеты", goals: "Цели", currency: "Конвертер", total_balance: "Общий баланс", income: "Доходы", expense: "Расходы", save: "Сохранить", cancel: "Отмена", convert: "Пересчитать" },
    az: { dashboard: "Panel", transactions: "Əməliyyatlar", accounts: "Hesablar", budgets: "Büdcələr", goals: "Məqsədlər", currency: "Valyuta", total_balance: "Ümumi balans", income: "Gəlirlər", expense: "Xərclər", save: "Yadda saxla", cancel: "Ləğv et", convert: "Çevir" }
};

function setLanguage(lang) {
    localStorage.setItem('pref_lang', lang);
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        el.innerText = i18n[lang][key] || key;
    });
}

function toggleAuthMode() {
    isLoginMode = !isLoginMode;
    document.getElementById('auth-title').innerText = isLoginMode ? 'Welcome Back' : 'Create Account';
    document.getElementById('auth-name').classList.toggle('hidden', isLoginMode);
}

async function handleAuth() {
    const email = document.getElementById('auth-email').value;
    const password = document.getElementById('auth-pass').value;
    const fullName = document.getElementById('auth-name').value;
    const url = isLoginMode ? '/api/auth/login' : '/api/auth/register';
    const body = isLoginMode ? { email, password } : { email, password, fullName };

    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok) { if (!isLoginMode) { alert('Success!'); toggleAuthMode(); } else initApp(); }
    else alert('Auth failed');
}

async function checkAuth() {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
        const user = await res.json();
        document.getElementById('user-name').innerText = user.fullName;
        document.getElementById('user-email').innerText = user.email;
        document.getElementById('user-avatar').innerText = user.fullName[0];
        initApp();
    }
}

async function logout() { await fetch('/api/auth/logout', { method: 'POST' }); location.reload(); }

function showSection(id) {
    document.querySelectorAll('main > section').forEach(s => s.classList.add('hidden'));
    document.getElementById('sec-' + id).classList.remove('hidden');
    document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active-section'));
    document.getElementById('nav-' + id).classList.add('active-section');

    if (id === 'dashboard') loadDashboard();
    if (id === 'transactions') loadTransactions();
    if (id === 'accounts') loadAccounts();
    if (id === 'budgets') loadBudgets();
    if (id === 'goals') loadGoals();
    if (id === 'currency') loadCurrencyOptions();
}

function openModal(id) {
    document.getElementById('modal-overlay').classList.remove('hidden');
    document.querySelectorAll('#modal-overlay > div').forEach(d => d.classList.add('hidden'));
    document.getElementById(id).classList.remove('hidden');
}
function closeModal() { document.getElementById('modal-overlay').classList.add('hidden'); }

async function loadDashboard() {
    const transactions = await (await fetch('/api/transactions')).json();
    const accounts = await (await fetch('/api/accounts')).json();

    let balance = accounts.reduce((sum, a) => sum + a.balance, 0);
    let income = transactions.filter(t => t.type === 'Income').reduce((sum, t) => sum + t.amount, 0);
    let expense = transactions.filter(t => t.type === 'Expense' || t.type === 'Transfer').reduce((sum, t) => sum + t.amount, 0);

    document.getElementById('total-balance').innerText = `$${balance.toFixed(2)}`;
    document.getElementById('total-income').innerText = `$${income.toFixed(2)}`;
    document.getElementById('total-expense').innerText = `$${expense.toFixed(2)}`;

    updateCharts(transactions);
}

function updateCharts(data) {
    const categories = {};
    data.filter(t => t.type === 'Expense').forEach(t => {
        categories[t.category] = (categories[t.category] || 0) + t.amount;
    });

    if (pieChart) pieChart.destroy();
    pieChart = new Chart(document.getElementById('pieChart'), {
        type: 'doughnut',
        data: {
            labels: Object.keys(categories),
            datasets: [{ data: Object.values(categories), backgroundColor: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'] }]
        },
        options: { plugins: { legend: { labels: { color: '#fff' } } } }
    });

    if (barChart) barChart.destroy();
    barChart = new Chart(document.getElementById('barChart'), {
        type: 'bar',
        data: {
            labels: ['Expenses', 'Income'],
            datasets: [{
                label: 'USD',
                data: [
                    data.filter(t => t.type === 'Expense' || t.type === 'Transfer').reduce((s,t)=>s+t.amount,0),
                    data.filter(t => t.type === 'Income').reduce((s,t)=>s+t.amount,0)
                ],
                backgroundColor: ['#ef4444', '#10b981']
            }]
        }
    });
}

async function loadTransactions() {
    const data = await (await fetch('/api/transactions')).json();
    const list = document.getElementById('transaction-list');
    list.innerHTML = data.map(t => `
        <tr class="border-b border-gray-700">
            <td class="p-4 text-gray-400 text-xs">${new Date(t.date).toLocaleDateString()}</td>
            <td class="p-4 font-bold">${t.description}</td>
            <td class="p-4"><span class="px-2 py-1 bg-gray-700 rounded text-xs">${t.category}</span></td>
            <td class="p-4 ${t.type === 'Income' ? 'text-green-400' : 'text-red-400'}">
                ${t.type === 'Income' ? '+' : '-'}$${t.amount.toFixed(2)}
            </td>
            <td class="p-4"><button onclick="deleteTransaction(${t.id})"><i class="fas fa-trash"></i></button></td>
        </tr>
    `).join('');

    const accounts = await (await fetch('/api/accounts')).json();
    const goals = await (await fetch('/api/goals')).json();
    document.getElementById('t-acc').innerHTML = accounts.map(a => `<option value="${a.id}">${a.name}</option>`).join('');
    document.getElementById('t-goal').innerHTML = goals.map(g => `<option value="${g.id}">${g.name}</option>`).join('');
}

function updateGoalSelect() {
    const type = document.getElementById('t-type').value;
    document.getElementById('t-goal').classList.toggle('hidden', type !== 'Transfer');
}

async function addTransaction() {
    const t = {
        description: document.getElementById('t-desc').value,
        amount: parseFloat(document.getElementById('t-amount').value),
        type: document.getElementById('t-type').value,
        category: document.getElementById('t-cat').value,
        accountId: parseInt(document.getElementById('t-acc').value),
        goalId: document.getElementById('t-type').value === 'Transfer' ? parseInt(document.getElementById('t-goal').value) : null
    };
    await fetch('/api/transactions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(t) });
    closeModal(); showSection('dashboard');
}

async function deleteTransaction(id) { await fetch(`/api/transactions/${id}`, { method: 'DELETE' }); loadTransactions(); }

async function loadAccounts() {
    const data = await (await fetch('/api/accounts')).json();
    document.getElementById('account-list').innerHTML = data.map(a => `
        <div class="bg-gray-800 p-6 rounded-2xl border border-gray-700">
            <h4 class="text-xl font-bold">${a.name}</h4>
            <p class="text-2xl font-bold text-blue-400">$${a.balance.toFixed(2)}</p>
        </div>
    `).join('');
}

async function addAccount() {
    const a = { name: document.getElementById('acc-name').value, balance: parseFloat(document.getElementById('acc-bal').value), type: document.getElementById('acc-type').value };
    await fetch('/api/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) });
    closeModal(); loadAccounts();
}

async function loadBudgets() {
    const budgets = await (await fetch('/api/budgets')).json();
    const transactions = await (await fetch('/api/transactions')).json();
    document.getElementById('budget-list').innerHTML = budgets.map(b => {
        const spent = transactions.filter(t => t.category === b.category && (t.type === 'Expense' || t.type === 'Transfer')).reduce((s,t) => s + t.amount, 0);
        const perc = Math.min((spent / b.limit) * 100, 100);
        return `
            <div class="bg-gray-800 p-6 rounded-2xl border border-gray-700">
                <div class="flex justify-between mb-2"><span class="font-bold">${b.category}</span><span>$${spent.toFixed(0)} / $${b.limit}</span></div>
                <div class="w-full bg-gray-700 h-2 rounded-full overflow-hidden mb-3"><div class="bg-blue-600 h-full" style="width: ${perc}%"></div></div>
                <button onclick="addNamedExpense('${b.category}')" class="text-xs text-blue-400 underline">+ Add Named Expense</button>
            </div>
        `;
    }).join('');
}

function addNamedExpense(cat) {
    const name = prompt("Name (e.g. Cinema):");
    const amt = prompt("Amount:");
    if(name && amt) {
        fetch('/api/accounts').then(r=>r.json()).then(accs => {
            const body = { description: name, amount: parseFloat(amt), type: 'Expense', category: cat, accountId: accs[0].id };
            fetch('/api/transactions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(()=>loadBudgets());
        });
    }
}

async function addBudget() {
    const b = { category: document.getElementById('bud-cat').value, limit: parseFloat(document.getElementById('bud-lim').value) };
    await fetch('/api/budgets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    closeModal(); loadBudgets();
}

async function loadGoals() {
    const data = await (await fetch('/api/goals')).json();
    document.getElementById('goal-list').innerHTML = data.map(g => {
        const perc = Math.min((g.currentAmount / g.targetAmount) * 100, 100);
        return `
            <div class="bg-gray-800 p-6 rounded-2xl border border-gray-700 text-center">
                <h4 class="font-bold">${g.name}</h4>
                <p class="text-xs text-gray-400 mb-2">$${g.currentAmount} / $${g.targetAmount}</p>
                <div class="w-full bg-gray-700 h-2 rounded-full"><div class="bg-yellow-500 h-full" style="width: ${perc}%"></div></div>
            </div>
        `;
    }).join('');
}

async function addGoal() {
    const g = { name: document.getElementById('goal-name').value, targetAmount: parseFloat(document.getElementById('goal-target').value), currentAmount: parseFloat(document.getElementById('goal-cur').value) };
    await fetch('/api/goals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(g) });
    closeModal(); loadGoals();
}

async function loadCurrencyOptions() {
    const res = await (await fetch('/api/currency/rates')).json();
    const keys = Object.keys(res.rates);
    document.getElementById('cur-from').innerHTML = keys.map(k => `<option value="${k}">${k}</option>`).join('');
    document.getElementById('cur-target').innerHTML = keys.map(k => `<option value="${k}">${k}</option>`).join('');
}

async function convertCurrency() {
    const amount = document.getElementById('cur-amount').value;
    const from = document.getElementById('cur-from').value;
    const target = document.getElementById('cur-target').value;
    const res = await (await fetch('/api/currency/rates')).json();
    const total = (amount / res.rates[from]) * res.rates[target];
    document.getElementById('cur-result').innerText = `${amount} ${from} = ${total.toFixed(2)} ${target}`;
}

function initApp() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('main-app').classList.remove('hidden');
    setLanguage(localStorage.getItem('pref_lang') || 'ru');
    showSection('dashboard');
}

checkAuth();
