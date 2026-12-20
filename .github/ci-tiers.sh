#!/bin/sh
# Prints what ci.yml should run, as key=value lines:
#   lint=true|false   npm run lint
#   parts=[...]       JSON list of engine jobs: ["quick"] (test/quick.js), ["engine-1","engine-2"] (the full `npm test`), or []
#   browsers=[...]    JSON list of browsers for the ui jobs ([] = none)
#   webkit_geom=true|false   a pull request that changes the page: WebKit's short geometry check (GEOM_ONLY=1 node test/ui.js) as well, which sees the line
#                     breaks only WebKit makes. Always false for the full suite, where WebKit runs whole.
# Argument "full": everything, full size, Chromium and WebKit (main, the nightly run, manual runs, a pull request with the `full` label).
# Argument "none": nothing (a nightly run when main has not changed).
# No argument: reads the changed file names (one per line) on stdin, for a pull request: what those files can affect, quick size, Chromium only.
# A file this script does not know about runs everything: the cost of a wrong guess is a longer run, not a missed check.
lint=false engine=false ui=false geom=false full=false
case "$1" in
  full) lint=true engine=true ui=true full=true ;;
  none) ;;
  *)
    while IFS= read -r f; do
      case "$f" in
        *.md|docs/*|LICENSE|*.png|*.gif|*.jpg) ;;                  # documentation and pictures: nothing (docs.yml has its own check)
        eslint.config.js|tsconfig.json) lint=true ;;
        package-lock.json|.github/workflows/ci.yml|.github/ci-tiers.sh)   # a new Playwright, or the CI itself: what main will run (full, with WebKit) has to pass before the merge
          lint=true engine=true ui=true full=true ;;
        engine.js|tutorial.js|stacks.js|view.js|saves.js|ui.js)    # rules, and page code that also has a no-browser check (test/tutorial.js reads ui.js)
          lint=true engine=true ui=true geom=true ;;
        test/ui*.js|test/notrim.js|test/offline.js|test/fonts/*)   # browser checks (test/ui-shards.js too: every Chromium job starts with its check that no part is left out)
          lint=true ui=true ;;
        test/*) lint=true engine=true ;;                           # the other checks run without a browser
        */*) lint=true engine=true ui=true geom=true ;;                      # .github/, a new folder: unknown
        *.js|*.css|*.html) lint=true ui=true geom=true ;;                    # page files at the top level (ui.js, lizhi.js, style.css, index.html ...)
        *) lint=true engine=true ui=true geom=true ;;                        # package.json, package-lock.json, unknown
      esac
    done ;;
esac
p='[]' b='[]'
if [ $full = true ]; then p='["engine-1","engine-2"]' b='["chromium","webkit"]' geom=false
else
  [ $engine = true ] && p='["quick"]'
  [ $ui = true ] && b='["chromium"]'
fi
echo "lint=$lint"; echo "parts=$p"; echo "browsers=$b"; echo "webkit_geom=$geom"
