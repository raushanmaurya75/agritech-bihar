#!/bin/sh
# Publishes ./dist to the gh-pages branch. Usage: GH_TOKEN=... sh scripts/deploy-pages.sh
set -e
node scripts/build-pages.js
cd dist
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="Raushan Maurya" -c user.email="raushanmaurya75@users.noreply.github.com" commit -qm "Deploy static site"
git push -q -f "https://raushanmaurya75:${GH_TOKEN}@github.com/raushanmaurya75/agritech-bihar.git" gh-pages
