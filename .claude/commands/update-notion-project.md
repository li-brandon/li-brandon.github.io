---
allowed-tools:
  - mcp__notion__notion-search
  - mcp__notion__notion-fetch
  - mcp__notion__notion-update-page
  - mcp__linear-server__list_issues
  - mcp__linear-server__get_issue
  - Bash
  - Read
  - Grep
  - Glob
description: Update Notion project documentation with current changes, tech stack, features, and Linear issues
argument-hint: "[project-name]"
---

# Update Notion Project Documentation

Update comprehensive project documentation in Notion including tech stack, features, Linear issues, and changelog.

## Instructions

### 1. Find the Notion Page

- If argument provided: Search for Notion page with name "$1"
- If no argument: Ask user which project to document
- Fetch the current page content to understand existing structure

### 2. Gather Project Information

**Git History:**

- Run `git log --oneline -20` to get recent commits
- Run `git log --format="%h %s%n%b" -10` for detailed commit messages

**Tech Stack:**

- Read `package.json` to identify:
  - Dependencies (React, Next.js, etc.)
  - DevDependencies (testing tools, build tools)
  - Scripts (dev, build, test commands)
- Check for framework-specific files (next.config.js, vite.config.ts, etc.)

**Project Structure:**

- List main directories (app/, components/, lib/, etc.)
- Identify key configuration files

**Environment Variables:**

- Look for `.env.example` or `.env.local` references
- Check for NEXT*PUBLIC* or other env var patterns in code

### 3. Find Related Linear Issues

- Search for Linear issues related to the project
- Get details for recent/important issues (LIB-XXX pattern)
- Organize by status: Todo, In Progress, Done
- Include PR links where available

### 4. Update the Notion Page

Create/update the following sections:

**Table of Contents:**

```markdown
<table_of_contents color="gray"/>
```

**Overview:**

- Brief project description
- Link to live site (if applicable)
- Tech stack summary

**Tech Stack:**

- Table with: Framework, Language, UI, Animations, Theming, Icons, Tooling, Testing

**Key Features:**

- List main features with descriptions
- Include recent additions

**Project Structure:**

- Directory tree in code block
- Annotate important directories

**Development Commands:**

- Table with: Command and Description
- Include: dev, build, lint, test

**Environment Variables:**

- Code block with required variables
- Description of each variable

**Links:**

- GitHub repository
- Linear project
- Live site (if applicable)

**Linear Issues:**

- Table for Todo items (Issue, Title, Priority)
- Table for Done items (Issue, Title, PR)

**Changelog:**

- Organized by month
- Group by feature/category
- Include issue numbers

### 5. Verify Update

- Fetch the page again to confirm changes
- Report success to user

## Best Practices

- Preserve existing formatting where possible
- Use tables for structured data
- Include clickable links to Linear issues and PRs
- Keep changelog in reverse chronological order
- Use emojis sparingly (🎯 for Todo, ✅ for Done)
- Add horizontal rules (---) between major sections

## Example Usage

```
/update-notion-project li-brandon.github.io
```

This will search for the "li-brandon.github.io" page in Notion and update it with current project information.

## Notes

- Requires Notion MCP server connection
- Requires Linear MCP server connection for issue tracking
- Works best in git repositories with conventional commit messages
- Page must exist in Notion (doesn't create new pages)
