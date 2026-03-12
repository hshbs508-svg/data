(function () {
    const STORE_KEY = 'gliderStore_v1';
    const ADMIN_PIN = '1234';
    const STATUS_OPTIONS = ['Pending', 'Confirmed', 'Cancelled', 'Completed'];

    function backendConfig() {
        return window.GLIDER_BACKEND || {};
    }

    function isBackendReady() {
        return backendConfig().ready === true;
    }
    function getStore() {
        const raw = localStorage.getItem(STORE_KEY);
        if (!raw) return { users: [], bookings: [], lastId: 1000 };
        try {
            const parsed = JSON.parse(raw);
            return {
                users: Array.isArray(parsed.users) ? parsed.users : [],
                bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
                lastId: typeof parsed.lastId === 'number' ? parsed.lastId : 1000
            };
        } catch (err) {
            return { users: [], bookings: [], lastId: 1000 };
        }
    }

    function saveStore(store) {
        localStorage.setItem(STORE_KEY, JSON.stringify(store));
    }

    function nextId(store) {
        store.lastId = (store.lastId || 1000) + 1;
        return store.lastId;
    }

    function normalizeEmail(email) {
        return (email || '').trim().toLowerCase();
    }

    function normalizePhone(phone) {
        return (phone || '').replace(/\s+/g, '');
    }

    function nowIso() {
        return new Date().toISOString();
    }

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatMoney(amount) {
        const numeric = Number(amount);
        if (!numeric || Number.isNaN(numeric)) return 'Price on request';
        if (typeof window.formatINR === 'function') return window.formatINR(numeric);
        try {
            return new Intl.NumberFormat('en-IN', {
                style: 'currency',
                currency: 'INR',
                maximumFractionDigits: 0
            }).format(numeric);
        } catch (err) {
            return `INR ${numeric.toFixed(0)}`;
        }
    }

    function formatDate(value) {
        if (!value) return 'Flexible';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return value;
        return date.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
    }

    function notify(message) {
        if (typeof window.showToast === 'function') {
            window.showToast(message);
            return;
        }
        alert(message);
    }

    function toggleBackendTabs() {
        const tabs = document.querySelectorAll('[data-backend-tab]');
        if (!tabs.length) return;
        const ready = isBackendReady();
        tabs.forEach((tab) => {
            tab.style.display = ready ? '' : 'none';
        });
    }

    function guardBackendPages() {
        if (isBackendReady()) return;
        if (!document.body) return;
        if (
            document.body.classList.contains('page-admin') ||
            document.body.classList.contains('page-bookings') ||
            document.body.classList.contains('page-dashboard')
        ) {
            notify('Backend not connected yet. Please set up Supabase to enable this page.');
            setTimeout(() => {
                window.location.href = 'index.html';
            }, 600);
        }
    }

    function findUser(store, email, phone) {
        const emailNorm = normalizeEmail(email);
        const phoneNorm = normalizePhone(phone);
        return store.users.find((user) => {
            if (emailNorm && user.email === emailNorm) return true;
            if (phoneNorm && user.phone === phoneNorm) return true;
            return false;
        });
    }

    function upsertUser(details) {
        const store = getStore();
        const email = normalizeEmail(details.email);
        const phone = normalizePhone(details.phone);
        let user = findUser(store, email, phone);
        if (!user) {
            user = {
                id: nextId(store),
                name: details.name || 'Customer',
                email,
                phone,
                createdAt: nowIso()
            };
            store.users.push(user);
        } else {
            user.name = details.name || user.name;
            user.email = email || user.email;
            user.phone = phone || user.phone;
        }
        saveStore(store);
        return user;
    }

    function createBooking(details) {
        const store = getStore();
        const id = nextId(store);
        const booking = {
            id,
            code: `GLD-${id}`,
            userId: details.userId,
            userName: details.userName,
            userEmail: normalizeEmail(details.userEmail),
            userPhone: normalizePhone(details.userPhone),
            type: details.type || 'Tour',
            destination: details.destination || 'Custom',
            title: details.title || 'Custom Booking',
            travelers: details.travelers || 1,
            startDate: details.startDate || '',
            endDate: details.endDate || '',
            price: details.price || '',
            status: details.status || 'Pending',
            notes: details.notes || '',
            createdAt: nowIso()
        };
        store.bookings.unshift(booking);
        saveStore(store);
        return booking;
    }

    function updateBooking(id, updates) {
        const store = getStore();
        const booking = store.bookings.find((item) => item.id === id);
        if (!booking) return null;
        Object.assign(booking, updates);
        saveStore(store);
        return booking;
    }

    function deleteBooking(id) {
        const store = getStore();
        store.bookings = store.bookings.filter((item) => item.id !== id);
        saveStore(store);
    }

    function listBookings() {
        const store = getStore();
        return store.bookings.slice().sort((a, b) => {
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
    }

    function searchBookings(query) {
        const store = getStore();
        const q = (query || '').trim().toLowerCase();
        if (!q) return [];
        return store.bookings.filter((booking) => {
            if (booking.code && booking.code.toLowerCase() === q) return true;
            if (booking.userEmail && booking.userEmail.toLowerCase().includes(q)) return true;
            if (booking.userPhone && booking.userPhone.toLowerCase().includes(q)) return true;
            if (booking.destination && booking.destination.toLowerCase().includes(q)) return true;
            if (booking.title && booking.title.toLowerCase().includes(q)) return true;
            return false;
        });
    }

    function renderUserSelect() {
        const select = document.getElementById('admin-user-select');
        if (!select) return;
        const store = getStore();
        if (!store.users.length) {
            select.innerHTML = '<option value="">No customers yet</option>';
            return;
        }
        select.innerHTML = '<option value="">Select customer</option>' + store.users.map((user) => {
            const label = user.name || user.email || user.phone || `Customer ${user.id}`;
            return `<option value="${user.id}">${escapeHtml(label)}</option>`;
        }).join('');
    }

    function statusBadge(status) {
        const tone = (status || '').toLowerCase();
        if (tone.includes('confirm')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        if (tone.includes('cancel')) return 'bg-rose-50 text-rose-700 border-rose-200';
        if (tone.includes('complete')) return 'bg-indigo-50 text-indigo-700 border-indigo-200';
        return 'bg-amber-50 text-amber-700 border-amber-200';
    }

    function renderAdminBookings() {
        const container = document.getElementById('admin-bookings-list');
        if (!container) return;
        const bookings = listBookings();
        if (!bookings.length) {
            container.innerHTML = '<p class="text-sm text-slate-500">No bookings yet. Add one above to get started.</p>';
            return;
        }
        container.innerHTML = bookings.map((booking) => {
            const statusClass = statusBadge(booking.status);
            return `
                <div class="border border-slate-200 rounded-xl p-4 bg-white">
                    <div class="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <p class="text-sm font-bold text-slate-900">${escapeHtml(booking.title)}</p>
                            <p class="text-xs text-slate-500 mt-1">Code: ${escapeHtml(booking.code)} · ${escapeHtml(booking.type)} · ${escapeHtml(booking.destination)}</p>
                            <p class="text-xs text-slate-500">Customer: ${escapeHtml(booking.userName || 'Guest')} · ${escapeHtml(booking.userEmail || booking.userPhone || 'No contact')}</p>
                            <p class="text-xs text-slate-400">Travel: ${escapeHtml(formatDate(booking.startDate))} - ${escapeHtml(formatDate(booking.endDate))}</p>
                        </div>
                        <div class="text-right">
                            <span class="inline-flex items-center text-[11px] font-bold px-2 py-1 rounded-full border ${statusClass}">${escapeHtml(booking.status || 'Pending')}</span>
                            <p class="text-sm font-bold text-brand mt-2">${escapeHtml(formatMoney(booking.price))}</p>
                        </div>
                    </div>
                    <div class="mt-3 flex flex-wrap items-center gap-2">
                        <select class="admin-status-select border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600" data-id="${booking.id}">
                            ${STATUS_OPTIONS.map((option) => `<option value="${option}" ${option === booking.status ? 'selected' : ''}>${option}</option>`).join('')}
                        </select>
                        <input type="number" min="0" class="admin-price-input border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 w-32" data-id="${booking.id}" value="${escapeHtml(booking.price || '')}" placeholder="Price">
                        <button class="admin-update-btn bg-brand text-white text-xs font-bold px-3 py-2 rounded-lg hover:bg-sky-600 transition" data-action="update-booking" data-id="${booking.id}">Update</button>
                        <button class="admin-delete-btn bg-rose-50 text-rose-600 text-xs font-bold px-3 py-2 rounded-lg hover:bg-rose-100 transition" data-action="delete-booking" data-id="${booking.id}">Delete</button>
                    </div>
                    ${booking.notes ? `<p class="text-xs text-slate-500 mt-2">Notes: ${escapeHtml(booking.notes)}</p>` : ''}
                </div>
            `;
        }).join('');
    }

    function renderDashboardResults(results) {
        const container = document.getElementById('dashboard-results');
        if (!container) return;
        if (!results.length) {
            container.innerHTML = '<p class="text-sm text-slate-500">No bookings matched that search.</p>';
            return;
        }
        container.innerHTML = results.map((booking) => {
            const statusClass = statusBadge(booking.status);
            return `
                <div class="border border-slate-200 rounded-xl p-4 bg-white">
                    <div class="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <p class="text-sm font-bold text-slate-900">${escapeHtml(booking.title)}</p>
                            <p class="text-xs text-slate-500 mt-1">Code: ${escapeHtml(booking.code)} · ${escapeHtml(booking.type)} · ${escapeHtml(booking.destination)}</p>
                            <p class="text-xs text-slate-500">Travel: ${escapeHtml(formatDate(booking.startDate))} - ${escapeHtml(formatDate(booking.endDate))}</p>
                        </div>
                        <div class="text-right">
                            <span class="inline-flex items-center text-[11px] font-bold px-2 py-1 rounded-full border ${statusClass}">${escapeHtml(booking.status || 'Pending')}</span>
                            <p class="text-sm font-bold text-brand mt-2">${escapeHtml(formatMoney(booking.price))}</p>
                        </div>
                    </div>
                    <p class="text-xs text-slate-500 mt-2">Booked for ${escapeHtml(booking.userName || 'Guest')} · ${escapeHtml(booking.userEmail || booking.userPhone || 'No contact')}</p>
                </div>
            `;
        }).join('');
    }

    function getQueryParam(key) {
        const params = new URLSearchParams(window.location.search || '');
        return params.get(key);
    }

    function initAdminPage() {
        if (!isBackendReady()) return;
        if (!document.body.classList.contains('page-admin')) return;
        const lock = document.getElementById('admin-lock');
        const content = document.getElementById('admin-content');
        const unlockBtn = document.getElementById('admin-unlock');
        const pinInput = document.getElementById('admin-pin');

        function unlock() {
            if (!lock || !content) return;
            lock.classList.add('hidden');
            content.classList.remove('hidden');
            renderUserSelect();
            renderAdminBookings();
        }

        if (sessionStorage.getItem('gliderAdmin') === 'true') {
            unlock();
        }

        if (unlockBtn && pinInput) {
            unlockBtn.addEventListener('click', () => {
                if (pinInput.value.trim() === ADMIN_PIN) {
                    sessionStorage.setItem('gliderAdmin', 'true');
                    notify('Admin unlocked.');
                    unlock();
                } else {
                    notify('Invalid admin PIN.');
                }
            });
        }

        const userForm = document.getElementById('admin-create-user');
        if (userForm) {
            userForm.addEventListener('submit', (event) => {
                event.preventDefault();
                const formData = new FormData(userForm);
                const name = formData.get('user_name');
                const email = formData.get('user_email');
                const phone = formData.get('user_phone');
                if (!name && !email && !phone) {
                    notify('Add a name, email, or phone number.');
                    return;
                }
                upsertUser({ name, email, phone });
                userForm.reset();
                renderUserSelect();
                notify('Customer saved.');
            });
        }

        const bookingForm = document.getElementById('admin-create-booking');
        if (bookingForm) {
            bookingForm.addEventListener('submit', (event) => {
                event.preventDefault();
                const formData = new FormData(bookingForm);
                const selectedUserId = formData.get('booking_user');
                const newName = formData.get('new_user_name');
                const newEmail = formData.get('new_user_email');
                const newPhone = formData.get('new_user_phone');

                let user = null;
                const store = getStore();
                if (selectedUserId) {
                    user = store.users.find((item) => String(item.id) === String(selectedUserId));
                }
                if (!user) {
                    if (!newName && !newEmail && !newPhone) {
                        notify('Select a customer or add new customer details.');
                        return;
                    }
                    user = upsertUser({ name: newName, email: newEmail, phone: newPhone });
                }

                const booking = createBooking({
                    userId: user.id,
                    userName: user.name,
                    userEmail: user.email,
                    userPhone: user.phone,
                    type: formData.get('booking_type'),
                    destination: formData.get('booking_destination'),
                    title: formData.get('booking_title'),
                    travelers: Number(formData.get('booking_travelers')) || 1,
                    startDate: formData.get('booking_start'),
                    endDate: formData.get('booking_end'),
                    price: Number(formData.get('booking_price')) || '',
                    status: formData.get('booking_status'),
                    notes: formData.get('booking_notes')
                });

                bookingForm.reset();
                renderUserSelect();
                renderAdminBookings();
                notify(`Booking ${booking.code} created.`);
            });
        }

        const list = document.getElementById('admin-bookings-list');
        if (list) {
            list.addEventListener('click', (event) => {
                const updateBtn = event.target.closest('[data-action="update-booking"]');
                const deleteBtn = event.target.closest('[data-action="delete-booking"]');
                if (updateBtn) {
                    const id = Number(updateBtn.getAttribute('data-id'));
                    const statusSelect = list.querySelector(`.admin-status-select[data-id="${id}"]`);
                    const priceInput = list.querySelector(`.admin-price-input[data-id="${id}"]`);
                    updateBooking(id, {
                        status: statusSelect ? statusSelect.value : 'Pending',
                        price: priceInput && priceInput.value ? Number(priceInput.value) : ''
                    });
                    renderAdminBookings();
                    notify('Booking updated.');
                }
                if (deleteBtn) {
                    const id = Number(deleteBtn.getAttribute('data-id'));
                    deleteBooking(id);
                    renderAdminBookings();
                    notify('Booking deleted.');
                }
            });
        }

        const refreshBtn = document.getElementById('admin-refresh');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                renderUserSelect();
                renderAdminBookings();
            });
        }
    }

    function initBookingPage() {
        if (!isBackendReady()) return;
        if (!document.body.classList.contains('page-bookings')) return;
        const form = document.getElementById('customer-booking-form');
        const result = document.getElementById('customer-booking-result');
        if (!form) return;

        form.addEventListener('submit', (event) => {
            event.preventDefault();
            const formData = new FormData(form);
            const name = formData.get('cust_name');
            const email = formData.get('cust_email');
            const phone = formData.get('cust_phone');

            if (!name && !email && !phone) {
                notify('Please share your name and contact details.');
                return;
            }

            const user = upsertUser({ name, email, phone });
            const booking = createBooking({
                userId: user.id,
                userName: user.name,
                userEmail: user.email,
                userPhone: user.phone,
                type: formData.get('cust_type'),
                destination: formData.get('cust_destination'),
                title: formData.get('cust_title'),
                travelers: Number(formData.get('cust_travelers')) || 1,
                startDate: formData.get('cust_start'),
                endDate: formData.get('cust_end'),
                price: Number(formData.get('cust_budget')) || '',
                status: 'Pending',
                notes: formData.get('cust_notes')
            });

            if (result) {
                result.classList.remove('hidden');
                result.innerHTML = `Request received. Your booking code is <strong>${escapeHtml(booking.code)}</strong>. ` +
                    `You can track it on the <a href="dashboard.html?q=${encodeURIComponent(booking.code)}" class="font-bold text-brand underline">dashboard</a>.`;
            }
            form.reset();
            notify('Booking request saved.');
        });
    }

    function initDashboardPage() {
        if (!isBackendReady()) return;
        if (!document.body.classList.contains('page-dashboard')) return;
        const input = document.getElementById('dashboard-query');
        const button = document.getElementById('dashboard-search');
        const resultsContainer = document.getElementById('dashboard-results');

        function runSearch(value) {
            const results = searchBookings(value);
            renderDashboardResults(results);
        }

        if (button && input) {
            button.addEventListener('click', () => runSearch(input.value));
            input.addEventListener('keyup', (event) => {
                if (event.key === 'Enter') runSearch(input.value);
            });
        }

        const query = getQueryParam('q');
        if (query && input) {
            input.value = query;
            runSearch(query);
        } else if (resultsContainer) {
            resultsContainer.innerHTML = '<p class="text-sm text-slate-500">Search with your email, phone, or booking code.</p>';
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        toggleBackendTabs();
        guardBackendPages();
        initAdminPage();
        initBookingPage();
        initDashboardPage();
    });
})();


