// For browsers from before 2020, which cannot read the app's code at all. Android 8 to 10 came with one of those (Android
// System WebView, or Chrome before Android 10), and the splash screen never hides by itself, so a phone that never
// updated it showed the logo forever. This says what to update instead. A plain script in the oldest way of writing, on
// its own and before the app: it has to run where nothing else does (tests/oldphones.test.ts).
(function () {
  function tooOld() {
    var view = document.getElementById('view');
    if (!view || !document.querySelector('#view .boot')) return; // the app is running: not our business
    var opening = document.getElementById('opening');
    if (opening) opening.parentNode.removeChild(opening); // the launch screen lies over what is said here
    var phone = !!(window.Capacitor && window.Capacitor.nativePromise);
    var android = /Android (\d+)/.exec(navigator.userAgent);
    var chrome = android && +android[1] < 10;
    var name = chrome ? 'Chrome' : 'Android System WebView';
    var iphone = typeof navigator.standalone === 'boolean'; // only Safari on an iPhone or iPad knows the word
    var card = function (title, text) {
      return '<div class="card" style="margin:0 16px"><h2 style="letter-spacing:0">' + title + '</h2>' + text + '</div>';
    };
    // A page that is not the app (the one for deleting an account) says in its own words what it needs.
    var own = view.getAttribute('data-old');
    if (own) {
      view.innerHTML = card('This browser is too old', '<p></p>');
      view.getElementsByTagName('p')[0].textContent = own;
      return;
    }
    view.innerHTML = phone
      ? card('This phone needs an update first',
          '<p>The part of Android that shows this app is too old on this phone. ' + (chrome ? 'It comes with Chrome. Update Chrome' : 'It is called Android System WebView. Update it') +
          ' in the Play Store, then open the app again.</p><p>Nothing you logged is lost.</p>' +
          '<a class="btn" href="https://play.google.com/store/apps/details?id=' + (chrome ? 'com.android.chrome' : 'com.google.android.webview') + '">Update ' + name + '</a>')
      : iphone
        ? card('This phone needs an update first',
            '<p>Safari gets newer only together with iOS. Open the phone’s Settings, General, Software Update, then open Cals and Reps again.</p>' +
            '<p>If there is no update, this phone is too old for the app. Nothing you logged is lost.</p>')
        : card('This browser is too old', '<p>Update it, then open Cals and Reps again. Nothing you logged is lost.</p>');
    document.body.setAttribute('data-tab', 'welcome'); // no tab bar: none of it works
    if (phone) window.Capacitor.nativePromise('SplashScreen', 'hide', { fadeOutDuration: 200 });
  }
  // Before Chrome 84 the parts of a row or a column (flex) have no space between them: cards touch, and two links read as
  // one word. The same space is given as margins there, worked out from the app's own stylesheet and put in front of it in
  // the same order, so between two rules of equal weight the app's own counts. Before Chrome 83 a button is no grid either,
  // and its icon stood at the left edge (a button of several parts: the end of src/styles.css).
  function space() {
    var chrome = /Chrome\/(\d+)/.exec(navigator.userAgent);
    if (!chrome || +chrome[1] > 84) return;
    var box = document.createElement('div');
    box.style.cssText = 'position:absolute;display:flex;flex-direction:column;row-gap:1px';
    box.innerHTML = '<i></i><i></i>';
    document.body.appendChild(box);
    var known = box.scrollHeight > 0;
    document.body.removeChild(box);
    if (known) return;
    [].forEach.call(document.styleSheets, function (sheet) {
      var at = {}, out = [], n = 0;
      [].forEach.call(sheet.cssRules, function (r) {
        if (r.selectorText) r.selectorText.split(',').forEach(function (name) {
          var s = name.trim(), o = at[s] || {}, c = r.style;
          if (!(c.display || c.flexDirection || c.flexWrap || c.rowGap || c.columnGap)) return;
          if (c.display) { o.flex = /flex/.test(c.display); o.grid = /grid/.test(c.display); }
          if (c.flexDirection) { o.down = /column/.test(c.flexDirection); o.turned = !o.down; }
          if (c.flexWrap) o.wrap = c.flexWrap === 'wrap';
          if (c.rowGap) o.y = c.rowGap;
          if (c.columnGap) o.x = c.columnGap;
          if (c.justifyItems === 'center' && c.alignItems === 'center') o.middle = true;
          delete at[s]; // named again: it counts from here
          at[s] = o;
        });
      });
      // What a name leaves out is said by the shorter one it is built on: ".chips" for ".chips.wrapc".
      function said(s, what) {
        for (var before; s !== before; s = s.replace(/(\.[\w-]+|\[[^\]]+\]|:[\w-]+(\([^)]*\))?)$/, '')) {
          if (at[s] && at[s][what] !== undefined) return at[s][what];
          before = s;
        }
      }
      function some(gap) { return gap && gap !== '0px' && gap !== 'normal'; }
      Object.keys(at).forEach(function (s) {
        var o = at[s], gap = o.down ? o.y : o.x, line = said(s, 'y');
        // To the right of all but the last, so a line that wraps still starts at the edge. A picture alone has words beside it,
        // which are not counted as a part, on the one side or the other.
        if (o.flex && some(gap)) {
          out.push(s + (o.down ? '>*+*{margin-top:' : '>*:not(:last-child){margin-right:') + gap + '}');
          if (!o.down) out.push(s + '>svg:only-child{margin-left:' + gap + ';margin-right:' + gap + ';flex-shrink:0}');
        }
        // "row" is written only where it turns a column: the space above its parts goes again.
        if (o.flex && o.turned) out.push(s + '>*+*{margin-top:0}');
        // Between the lines of a row that wraps: half above and half below, so a single line stays in the middle.
        if (o.wrap && some(line)) out.push(s + '>*{margin-top:calc(' + line + ' / 2);margin-bottom:calc(' + line + ' / 2)}');
        // A row that is a grid under its longer name has a space of its own.
        if (o.grid && said(s.replace(/(\.[\w-]+|\[[^\]]+\])$/, ''), 'flex')) out.push(s + '>*{margin:0}');
        if (o.grid && o.middle) out.push(s + '>svg:only-child{margin:auto}');
      });
      out.forEach(function (rule) {
        try { sheet.insertRule(rule, n); n++; } catch (e) { /* a name this browser cannot read */ }
      });
    });
  }
  space();
  // Before 2017 a browser skips the app's kind of script without a word.
  if (!('noModule' in document.createElement('script'))) tooOld();
  // Later ones stop at the first thing they cannot read, and say so here.
  window.addEventListener('error', function (e) {
    if (/SyntaxError/.test(e.message)) tooOld();
  });
})();
