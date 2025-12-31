# Vulnerability Analyzer Tool

A tool that helps you cut through the noise in OWASP Dependency-Check reports. It takes your HTML reports, figures out which vulnerabilities are actually real, filters out the false positives, and gives you a clean list of what you actually need to worry about.

## What it does

When you run OWASP Dependency-Check, you often get a ton of vulnerabilities reported. Many of them are false positives - maybe the version doesn't match, or the dependency isn't even used in production, or it's not reachable in your code. This tool analyzes all that and separates the real issues from the noise.

It extracts data from the summary table in OWASP HTML reports and then:
- Detects false positives (version mismatches, dev-only deps, unreachable code, etc.)
- Shows you only the real vulnerabilities
- Lets you export results in different formats
- Can generate AI-powered reports if you have a Groq API key

## Setup

You'll need Node.js installed. Then:

1. Install server dependencies:
```bash
cd server
npm install
```

2. Install client dependencies:
```bash
cd ../client
npm install
```

3. Create a `.env` file in the `server/` folder:
```
PORT=3001
GROQ_API_KEY=your_key_here
```

The Groq API key is optional - you can still use the tool without it, you just won't get the AI-generated reports.

## Running it

Start the server first:
```bash
cd server
npm run dev
```

Then start the client in another terminal:
```bash
cd client
npm run dev
```

The server runs on port 3001, and the client usually runs on port 5173. Open your browser to the client URL.

## How to use

1. Upload your OWASP HTML report (this is required)
2. Optionally upload your dependency manifest (package.json, pom.xml, etc.) - this helps with better false positive detection
3. Click analyze
4. Review the results - you'll see true vulnerabilities and false positives separated out
5. Export if you want (PDF, HTML, or JSON)

## Project structure

It's split into two parts:
- `client/` - React frontend
- `server/` - Express backend that does the actual analysis

The server parses the HTML, extracts the summary table, runs the false positive detection logic, and returns the results. The client just displays everything nicely.

## Tech stack

- React + Vite for the frontend
- Express for the backend
- htmlparser2 to parse the OWASP HTML reports
- Groq SDK for AI report generation (optional)

## How it works

The tool reads the summary table from OWASP HTML reports. It looks at each row and extracts:
- Package name
- Vulnerability IDs (CVEs)
- Severity
- Evidence count

Then it runs false positive detection by checking things like:
- Does the version in the report match what's actually in your manifest?
- Is this dependency even used in production?
- Can the vulnerable code actually be reached?

After filtering, you get a clean list of real vulnerabilities that need attention.

## Notes

- Keep your API keys in the `.env` file, don't commit them
- File uploads are limited to 50MB
- The tool only accepts HTML reports right now (the old XML/JSON parsing was removed)

Sample test files are in the `sample-data/` folder if you want to try it out.
