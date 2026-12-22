// For browsers from before 2020, which cannot read the app's code at all. Android 8 to 10 came with one of those (Android
// System WebView, or Chrome before Android 10), and the splash screen never hides by itself, so a phone that never
// updated it showed the logo forever. This says what to update instead. A plain script in the oldest way of writing, on
// its own and before the app: it has to run where nothing else does (tests/oldphones.test.ts).
(function () {
  function tooOld() {
    var view = document.getElementById('view');
    if (!view || !document.querySelector('#view .boot')) return; // the app is running: not our business
    var phone = !!(window.Capacitor && window.Capacitor.nativePromise);
    var android = /Android (\d+)/.exec(navigator.userAgent);
    var chrome = android && +android[1] < 10;
    var name = chrome ? 'Chrome' : 'Android System WebView';
    var card = function (title, text) {
      return '<div class="card" style="margin:0 16px"><h2 style="letter-spacing:0">' + title + '</h2>' + text + '</div>';
    };
    view.innerHTML = phone
      ? card('This phone needs an update first',
          '<p>The part of Android that shows this app is too old on this phone. ' + (chrome ? 'It comes with Chrome. Update Chrome' : 'It is called Android System WebView. Update it') +
          ' in the Play Store, then open the app again.</p><p>Nothing you logged is lost.</p>' +
          '<a class="btn" href="https://play.google.com/store/apps/details?id=' + (chrome ? 'com.android.chrome' : 'com.google.android.webview') + '">Update ' + name + '</a>')
      : card('This browser is too old', '<p>Update it, then open Cals and Reps again. Nothing you logged is lost.</p>');
    document.body.setAttribute('data-tab', 'welcome'); // no tab bar: none of it works
    if (phone) window.Capacitor.nativePromise('SplashScreen', 'hide', { fadeOutDuration: 200 });
  }
  // Before 2017 a browser skips the app's kind of script without a word.
  if (!('noModule' in document.createElement('script'))) tooOld();
  // Later ones stop at the first thing they cannot read, and say so here.
  window.addEventListener('error', function (e) {
    if (/SyntaxError/.test(e.message)) tooOld();
  });
})();
