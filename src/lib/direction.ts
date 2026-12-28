/**
 * The direction of a move between pages. Going into a text moves forward; going back in the
 * history, or up to the landing, moves back. The page being shown says so with a view
 * transition type, and global.css turns it into a side.
 *
 * On an iPhone the way back is a swipe that Safari already animates, and a page cannot tell
 * it from a tap on "back", so there the page just appears instead of moving twice.
 */
export const directionScript = (): string =>
  // A skipped transition (a second tap, a resize) rejects this promise, and is not an error.
  "addEventListener('pagereveal',function(e){var t=e.viewTransition;if(!t)return;t.ready.catch(function(){});" +
  "var a=self.navigation&&navigation.activation,b=location.pathname==='/';" +
  "if(a&&a.from&&a.navigationType==='traverse'){if(CSS.supports('-webkit-touch-callout','none')){t.skipTransition();return}" +
  "b=a.entry.index<a.from.index}if(b&&t.types)t.types.add('back')});";
