# SalesDoctor

A web app that helps explain why retail sales dropped.

**Live Demo:** https://salesdoctor.onrender.com

*The free server may take about a minute to wake up.*

## Screenshots
<img src="dashboard.jpg" width="300" alt="SalesDoctor dashboard">
<img src="ai-analyst.jpg" width="300" alt="AI Analyst answer">

## Features
- Upload CSV or Excel sales files
- Data cleaning with a report on duplicate, missing and invalid rows
- Month-to-month drop analysis by product, category and region
- Volume vs. price breakdown
- Charts, including a waterfall chart
- SQL Inspector for simple queries (custom parser)
- AI explanations using the Gemini API
- PDF report export

## Tech Stack
TypeScript, React, Vite, Express, Tailwind CSS, Gemini API

## Run Locally
1. Install Node.js
2. Run `npm install`
3. Copy `.env.example` to `.env` and add your `GEMINI_API_KEY`
4. Run `npm run dev`
5. Open http://localhost:3000

## Sample Data
The built-in sample datasets are synthetic.

## Author
Swathi M
