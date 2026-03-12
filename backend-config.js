(function () {
    window.GLIDER_BACKEND = window.GLIDER_BACKEND || {
        ready: false,
        provider: 'supabase',
        supabase: {
            url: '',
            anonKey: ''
        },
        admins: []
    };
})();
