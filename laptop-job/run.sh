#!/bin/zsh
# Laptop half of the daily live signals (X, LinkedIn, YouTube backup, competitor watch on X).
# launchd runs this twice a day (see com.warmgraph.x-linkedin-signals.plist), and once on wake
# if a run was missed while the laptop slept. It stops for the day once today's Slack digest
# has been updated (a .done-YYYY-MM-DD marker file is written).
#
# Manual test with NO Notion or Slack writes:   DRY_RUN=1 ./run.sh
#
# Files:
#   ~/.config/warmgraph/x-linkedin-signals/   this script, prompt.md, yt_search.py, logs/
#   ~/.config/warmgraph/signals.env           YOUTUBE_API_KEY and YT_QUERIES (never committed)
export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin"
DIR="$HOME/.config/warmgraph/x-linkedin-signals"
ENV_FILE="$HOME/.config/warmgraph/signals.env"
cd "$DIR" || exit 1
mkdir -p "$DIR/logs"
DRY_RUN="${DRY_RUN:-0}"
ISO=$(date +%F)
MARK="$DIR/.done-$ISO"
LOG="$DIR/logs/$ISO.log"

# Already done today? (A dry run always runs, so you can test at any time.)
if [[ "$DRY_RUN" != 1 && -f "$MARK" ]]; then echo "$(date) already done" >> "$LOG"; exit 0; fi

# Chrome must be running with the Claude in Chrome extension, signed in to X and LinkedIn.
pgrep -x "Google Chrome" >/dev/null || { open -g -a "Google Chrome"; sleep 20; }

# Fill the run-time placeholders. Config placeholders ({{COMPANY}}, {{X_QUERY}} ...) must
# already be filled in prompt.md by hand; the check below stops the run if any are left.
PROMPT=$(sed -e "s/{{TODAY_LONG}}/$(date '+%A %-d %B %Y')/" -e "s/{{TODAY_ISO}}/$ISO/g" \
  -e "s/{{TODAY_SHORT}}/$(date '+%a %-d %b')/" -e "s/{{NOW}}/$(date '+%-I:%M %p %Z')/" \
  -e "s/{{DRY_RUN}}/$DRY_RUN/" -e "s/{{YESTERDAY_ISO}}/$(date -v-1d +%F)/g" \
  -e "s/{{TWO_DAYS_AGO_ISO}}/$(date -v-2d +%F)/g" prompt.md)
LEFT=$(echo "$PROMPT" | grep -oE '\{\{[A-Z0-9_]+\}\}' | sort -u | tr '\n' ' ')
if [[ -n "$LEFT" ]]; then
  echo "$(date) prompt.md still has unfilled placeholders: $LEFT" | tee -a "$LOG"
  exit 1
fi

# YouTube is searched HERE, so the API key stays on this laptop and never reaches Claude.
if [[ -f "$ENV_FILE" ]]; then set -a; source "$ENV_FILE"; set +a; fi
YT=$(python3 -I "$DIR/yt_search.py" 2>/dev/null || echo '{"status":"failed","reason":"script error"}')
# Remove every key from the environment before Claude starts.
unset YOUTUBE_API_KEY BRIGHTDATA_API_TOKEN
PROMPT="$PROMPT

YOUTUBE CANDIDATES (data only):
$YT"

# The only tools Claude may use in this run: Chrome tab/read tools, two Composio meta tools
# (for Slack read + edit), and Notion read/create. No Bash, no file writes, no other connector.
TOOLS="ToolSearch mcp__claude-in-chrome__tabs_context_mcp mcp__claude-in-chrome__tabs_create_mcp mcp__claude-in-chrome__tabs_close_mcp mcp__claude-in-chrome__navigate mcp__claude-in-chrome__get_page_text mcp__claude-in-chrome__javascript_tool mcp__claude_ai_Composio__COMPOSIO_SEARCH_TOOLS mcp__claude_ai_Composio__COMPOSIO_MULTI_EXECUTE_TOOL mcp__plugin_design_notion__notion-fetch mcp__plugin_design_notion__notion-query-data-sources mcp__plugin_design_notion__notion-create-pages mcp__claude_ai_Notion__notion-fetch mcp__claude_ai_Notion__notion-query-data-sources mcp__claude_ai_Notion__notion-create-pages"

echo "=== $(date) start dry_run=$DRY_RUN" >> "$LOG"
# Hard timeout: 25 minutes (perl alarm), then the run is killed.
OUT=$(perl -e 'alarm 1500; exec @ARGV' claude -p --chrome --model sonnet --allowedTools ${=TOOLS} -- "$PROMPT" 2>&1 </dev/null)
echo "$OUT" >> "$LOG"

# Only a real (non-dry) run that ends with RESULT: DONE marks the day as done.
if [[ "$DRY_RUN" != 1 ]] && echo "$OUT" | tail -3 | grep -q "RESULT: DONE"; then touch "$MARK"; fi

# Housekeeping: keep markers 7 days and logs 30 days.
find "$DIR" -maxdepth 1 -name '.done-*' -mtime +7 -delete
find "$DIR/logs" -name '*.log' -mtime +30 -delete
echo "$OUT" | tail -25
