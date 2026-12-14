#!/bin/bash
# Paste this into Oracle Cloud when creating the server:
#   Create instance > Show advanced options > Management > Paste cloud-init script
# Change the two lines below first. The site sets itself up about 10 minutes after the server starts.
export DOMAIN="pickmemate.com"
export SITE_PASSWORD="change-me"     # leave as "" to make the site public

export GEMINI_API_KEY=""
curl -fsSL https://raw.githubusercontent.com/honfolk-crypto/pick-me-mate/main/deploy/oracle/setup.sh -o /root/setup.sh
bash /root/setup.sh > /var/log/pickmemate-setup.log 2>&1
