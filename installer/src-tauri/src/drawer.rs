//! Resizes the window around the page when the drawer opens or closes.
//!
//! WebKit repaints a resized page slightly after the window has changed, and macOS shifts
//! the old picture until then, which looks like the whole window jumping. The page
//! therefore keeps its size: while the drawer is closed, the page extends below the
//! window's bottom edge and the drawer is simply out of sight.
use block2::RcBlock;
use objc2::Message;
use objc2_app_kit::{
    NSAnimatablePropertyContainer, NSAnimationContext, NSAutoresizingMaskOptions as Mask, NSView,
    NSWindow, NSWindowStyleMask,
};
use objc2_foundation::{NSPoint, NSRect, NSSize};
use std::sync::mpsc::{channel, Sender};
use tauri::WebviewWindow;

/// Sizes in logical pixels.
#[derive(Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Layout {
    /// Change of the window height. Ignored when the window is maximized or full screen.
    grow: f64,
    /// Height of the page below the window's bottom edge.
    below: f64,
    min_width: f64,
    min_height: f64,
    animate: bool,
}

/// Returns the page height once the window has its final size.
#[tauri::command]
pub(super) async fn set_drawer(window: WebviewWindow, layout: Layout) -> Result<f64, String> {
    let (done, finished) = channel();
    window
        .with_webview(move |webview| {
            // SAFETY: Tauri runs this on the main thread with pointers to live objects.
            let (page, window) = unsafe {
                (&*webview.inner().cast::<NSView>(), &*webview.ns_window().cast::<NSWindow>())
            };
            apply(page, window, layout, done);
        })
        .map_err(|e| e.to_string())?;
    // Fails when `apply` gave up, which leaves the window as it was.
    finished.recv().map_err(|_| "无法调整窗口".into())
}

fn apply(page: &NSView, window: &NSWindow, layout: Layout, done: Sender<f64>) {
    let Some(parent) = (unsafe { page.superview() }) else {
        return;
    };
    let size = parent.bounds().size;
    let fixed = window.isZoomed() || window.styleMask().contains(NSWindowStyleMask::FullScreen);
    let grow = if fixed { 0.0 } else { layout.grow.max(layout.min_height - size.height) };
    let height = size.height + grow + layout.below;
    window.setContentMinSize(NSSize::new(layout.min_width, layout.min_height));

    // Keep the page's size and its distance to the top edge while the window changes.
    page.setAutoresizingMask(Mask::ViewWidthSizable | Mask::ViewMinYMargin);
    page.setFrame(NSRect::new(
        NSPoint::new(0.0, size.height - height),
        NSSize::new(size.width, height),
    ));
    let finish = {
        let page = page.retain();
        move || {
            page.setAutoresizingMask(Mask::ViewWidthSizable | Mask::ViewHeightSizable);
            let _ = done.send(height);
        }
    };

    let mut frame = window.frame();
    frame.size.height += grow;
    frame.origin.y -= grow;
    if let Some(screen) = window.screen().filter(|_| grow > 0.0) {
        // Move up rather than open the drawer below the edge of the screen.
        let visible = screen.visibleFrame();
        let highest = visible.origin.y + visible.size.height - frame.size.height;
        frame.origin.y = frame.origin.y.max(visible.origin.y).min(highest);
    }
    if !layout.animate || grow == 0.0 {
        window.setFrame_display(frame, true);
        return finish();
    }
    let window = window.retain();
    let changes = RcBlock::new(move |context: std::ptr::NonNull<NSAnimationContext>| {
        // SAFETY: AppKit passes a valid context.
        unsafe { context.as_ref() }.setDuration(0.18);
        window.animator().setFrame_display(frame, true);
    });
    NSAnimationContext::runAnimationGroup_completionHandler(&changes, Some(&RcBlock::new(finish)));
}
