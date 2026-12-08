// Site studio's start (Lens's own file): once Lens Browser has handed over the saved drafts, open
// TribeCode's designer on this PC's design, with no project and no server (docs/plans/site-studio.md).
(function () {
  'use strict';
  window.LensStudio.ready.then(function () {
    var D = window.TribeSiteDesigner;
    if (!D) return;
    return D.open({ pid: '' });
  }).then(function () {
    document.body.classList.remove('lens-loading');
  }, function () {
    document.body.classList.remove('lens-loading');
    window.LensStudio.note('Site studio could not start. Close the tab and open it again.');
  });
})();
