#!/bin/bash

# --- Auto-Pilot Hackathon Submission Script ---
# This script automates the git initialization, staging, and pushing process.

echo "🚀 Starting Auto-Pilot Hackathon Submission..."

# 1. Initialize git repo in the current directory if one doesn't exist
if [ ! -d .git ]; then
    git init
    echo "✅ Initialized empty Git repository."
else
    echo "ℹ️ Git repository already exists."
fi

# 2. Add all files
echo "📦 Staging files..."
git add .

# 3. Commit them
echo "💾 Committing changes..."
git commit -m "Auto-Pilot: Final Hackathon Submission & Bounty Files"

# 4. Prompt the user for a GitHub repository URL and push to it
echo "------------------------------------------------"
read -p "🔗 Enter GitHub Repository URL (e.g., https://github.com/user/repo.git): " repo_url

if [ -z "$repo_url" ]; then
    echo "⚠️ No repository URL provided. Skipping push."
    echo "You can manually push later using:"
    echo "  git remote add origin <URL>"
    echo "  git push -u origin main"
else
    # Check if origin already exists
    if git remote | grep -q 'origin'; then
        git remote set-url origin "$repo_url"
    else
        git remote add origin "$repo_url"
    fi
    
    echo "📤 Pushing to GitHub (main branch)..."
    git branch -M main
    git push -u origin main
    
    if [ $? -eq 0 ]; then
        echo "🎉 Successfully pushed to $repo_url"
    else
        echo "❌ Push failed. Please check your credentials and URL."
    fi
fi

echo "✅ Done! All 'Auto-Pilot' files are staged/committed."
