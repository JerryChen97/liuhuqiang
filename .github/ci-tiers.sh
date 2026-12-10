#!/bin/sh
# Reads the changed file names (one per line) on stdin and prints what ci.yml should run, as key=value lines:
#   lint=true|false   eslint and tsc (they run inside the engine-1 job)
#   e1=true|false     npm run test:engine-1        e2=true|false   npm run test:engine-2
#   parts=[...]       JSON list of the engine jobs to run (engine-1 carries lint, so it is in when lint or e1 is on)
#   browsers=[...]    JSON list of browsers for the ui jobs ([] = none)
# With the argument "full" it ignores stdin and prints everything on (pushes to main, manual runs).
# A file this script does not know about runs everything: the cost of a wrong guess is a longer run, not a missed check.
lint=false e1=false e2=false chromium=false webkit=false
all() { lint=true e1=true e2=true chromium=true webkit=true; }
if [ "$1" = full ]; then all; else
  while IFS= read -r f; do
    case "$f" in
      *.md|docs/*|LICENSE|*.png|*.gif|*.jpg) ;;                      # documentation and pictures: nothing (docs.yml has its own check)
      package.json|package-lock.json|.github/*) all ;;               # the checks themselves changed
      eslint.config.js|tsconfig.json) lint=true ;;
      engine.js|tutorial.js)                                         # rules: engine checks and one browser
        lint=true e1=true e2=true chromium=true ;;
      stacks.js|view.js|saves.js)                                    # page code that also has a no-browser check (test/<name>.js)
        lint=true e2=true chromium=true webkit=true ;;
      test/ui*.js|test/notrim.js|test/offline.js|test/fonts/*)       # browser checks
        lint=true chromium=true webkit=true ;;
      test/*)                                                        # the other checks run without a browser
        lint=true e1=true e2=true ;;
      */*) all ;;                                                    # any other folder: unknown
      *.js|*.css|*.html)                                             # page files at the top level (ui.js, lizhi.js, arrange.js, style.css, index.html ...)
        lint=true chromium=true webkit=true ;;
      *) all ;;
    esac
  done
fi
b=
[ $chromium = true ] && b='"chromium"'
[ $webkit = true ] && b="${b:+$b,}\"webkit\""
p=
if [ $lint = true ] || [ $e1 = true ]; then p='"engine-1"'; fi
[ $e2 = true ] && p="${p:+$p,}\"engine-2\""
echo "lint=$lint"; echo "e1=$e1"; echo "parts=[$p]"; echo "browsers=[$b]"
