#!/bin/sh
# Whether .github/workflows/pages.yml publishes commit $1, whose full CI run on main (ci.yml) has just passed. $2: main's newest commit now.
# Prints one line and exits 0:
#   publish        $1 is main's newest commit, or every file changed after it is documentation or a picture: ci.yml does not run for those, so no newer run
#                  of it will come, and the page files are the ones that were tested
#   skip <reason>  a newer commit of main changed a file ci.yml checks (its own run decides; a newer push cancels the older run, so this happens only when an
#                  older run passed late, for instance when it was run again), or $1 is not on main
# Run it in a clone that has both commits.
tested=$1 tip=$2
if ! git merge-base --is-ancestor "$tested" "$tip" 2>/dev/null; then echo "skip $tested is not on main"; exit 0; fi
git diff --name-only "$tested" "$tip" | {
  while IFS= read -r f; do
    case "$f" in
      *.md|docs/*|LICENSE|*.png|*.gif|*.jpg) ;;      # the paths-ignore list of ci.yml (test/pages-gate.js checks that the two lists are the same)
      *) echo "skip $f changed after it"; exit 0 ;;
    esac
  done
  echo publish
}
