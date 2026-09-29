/* مُنجَز — تنبيهات لحظية: يتصل بالسوكيت مرة واحدة ويعرض أي تنبيه جديد كـ toast + عدّاد الجرس */
(function () {
  var unread = 0;

  function renderBadge() {
    document.querySelectorAll('a[href*="notifications"]').forEach(function (a) {
      var b = a.querySelector('.notif-count');
      if (unread > 0) {
        if (!b) {
          b = document.createElement('span');
          b.className = 'notif-count badge text-bg-danger ms-1';
          a.appendChild(b);
        }
        b.innerText = unread > 9 ? '+9' : unread;
      } else if (b) {
        b.remove();
      }
    });
  }

  function refreshCount() {
    if (typeof ApiService === 'undefined' || !AuthManager.getToken()) return;
    ApiService.getNotifications({ limit: 30 }).then(function (r) {
      var arr = (r.data && r.data.notifications) || [];
      unread = arr.filter(function (n) { return !n.isRead; }).length;
      renderBadge();
    }).catch(function () {});
  }

  function init() {
    if (typeof io === 'undefined') return;
    if (typeof AuthManager === 'undefined' || !AuthManager.getToken()) return;
    var socket;
    try {
      socket = io(CONFIG.SERVER_URL, { auth: { token: AuthManager.getToken() } });
    } catch (e) { return; }
    window.MnjzSocket = socket;
    socket.on('notification:new', function (n) {
      n = n || {};
      try { toast((n.title || 'تنبيه جديد') + (n.message ? ' — ' + n.message : ''), 'info'); } catch (e) {}
      unread += 1;
      renderBadge();
      if (typeof window.onRealtimeNotification === 'function') {
        try { window.onRealtimeNotification(n); } catch (e) {}
      }
    });
    refreshCount();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
