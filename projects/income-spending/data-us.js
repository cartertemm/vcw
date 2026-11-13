window.FLOWCHARTS = window.FLOWCHARTS || {};
window.FLOWCHARTS.us = {
	name: "United States",
	image: "Personal Income Spending Flowchart - United States - Imgur.jpg",
	credits: "Created by /u/atlasvoid, 2016; based off flowchart created by /u/beached89",
	phases: [
		"Step 0: Budget & reduce expenses, set realistic goals",
		"Step 1: Build an emergency fund",
		"Step 2: Employer-sponsored matching funds",
		"Step 3: Pay down high/moderate interest debts",
		"Step 4: Savings for retirement in an IRA & higher education expenses",
		"Step 5: Save more for retirement",
		"Step 6: Save for other goals & advanced methods"
	],
	notes: [
		{
			title: "A note on Entertainment Expenses:",
			text: "Entertainment expenses are certainly discretionary, however, if you are dedicated to achieving financial health and getting rid of debt, it is best to keep discretionary spending at an absolute minimum until your high interest debt, and possibly moderate interest debt is paid off. Informed decision making (paired with common sense) can be a great tool to employ while forming a healthy financial strategy; use it!"
		},
		{
			title: "Disclaimer:",
			text: "This chart is a supplemental guide, there are circumstances where you may need to alter your approach (such as earning income that exceeds the Roth IRA limit, thus creating need to pursue Backdoor Roth contributions). To make optimal financial decisions for your unique situation (Snowball vs. Avalanche, Roth vs. Traditional, etc.), it is vital to spend the time cultivating the necessary knowledge to enable you to move forward from an informed place of strength."
		}
	],
	start: "budget",
	nodes: {
		"budget": {
			phase: 0,
			title: "Create Budget",
			detail: "(Fundamental to a sound financial footing is knowing where your money is going, budgeting helps you see your sources of income less your expenses.)",
			links: [{ label: "Next", to: "rent" }]
		},
		"rent": {
			phase: 0,
			title: "Pay Rent/Mortgage",
			detail: "(Including renters or homeowners insurance, if required)",
			links: [{ label: "Next", to: "food" }]
		},
		"food": {
			phase: 0,
			title: "Buy Food/Groceries",
			detail: "(Depending on the severity of your situation and needs, you may wish to prioritize utilities before this node.)",
			links: [{ label: "Next", to: "essentials" }]
		},
		"essentials": {
			phase: 0,
			title: "Pay Essential Items",
			detail: "(Power, water, heat, toiletries, etc.)",
			links: [{ label: "Next", to: "income-expenses" }]
		},
		"income-expenses": {
			phase: 0,
			title: "Pay Income Earning Expenses",
			detail: "(Necessary transportation expenses, possibly Internet/phone, anything required to continue earning income)",
			links: [{ label: "Next", to: "health-care" }]
		},
		"health-care": {
			phase: 0,
			title: "Pay Health Care",
			detail: "(Health insurance and health care expenses)",
			links: [{ label: "Next", to: "minimum-payments" }]
		},
		"minimum-payments": {
			phase: 0,
			title: "Make Minimum Payments On All Debts & Loans",
			detail: "(Student loans, credit cards, etc.)",
			links: [{ label: "Next", to: "small-emergency-fund" }]
		},
		"small-emergency-fund": {
			phase: 1,
			title: "Build Small Emergency Fund",
			detail: "(Either $1000 or one months' worth of expenses, whichever is greater; use a savings or checking account.)",
			links: [{ label: "Next", to: "non-essential-bills" }]
		},
		"non-essential-bills": {
			phase: 1,
			title: "Pay Any Non-Essential Bills in Full",
			detail: "(Cable, Internet, phone, etc.)",
			links: [{ label: "Next", to: "employer-match" }]
		},
		"employer-match": {
			phase: 2,
			title: "Does your employer offer a retirement account with an employer match?",
			detail: "",
			links: [{ label: "Yes", to: "contribute-match" }, { label: "No", to: "high-interest-debt" }]
		},
		"contribute-match": {
			phase: 2,
			title: "Contribute the amount needed to get the full employer match, but nothing above that amount.",
			detail: "",
			links: [{ label: "Next", to: "high-interest-debt" }]
		},
		"high-interest-debt": {
			phase: 3,
			title: "Do you have any high interest debt?",
			detail: "(i.e., debt with an interest rate of 10% or higher)",
			links: [{ label: "Yes", to: "high-interest-methods" }, { label: "No", to: "large-emergency-fund" }]
		},
		"high-interest-methods": {
			phase: 3,
			title: "Evaluate the merits of the \"Avalanche\" and \"Snowball\" methods and their advantages in your personal financial/psychological situation and apply accordingly to pay off these debts.",
			detail: "",
			links: [{ label: "Next", to: "high-interest-debt" }]
		},
		"large-emergency-fund": {
			phase: 1,
			title: "Increase Emergency Fund to 3-6 Months Living Expenses",
			detail: "(Use a savings or checking account)",
			links: [{ label: "Next", to: "moderate-interest-debt" }]
		},
		"moderate-interest-debt": {
			phase: 3,
			title: "Do you have any moderate interest debt?",
			detail: "(i.e., remaining debt over 4-5% interest rate, excluding mortgage)",
			links: [{ label: "Yes", to: "moderate-interest-methods" }, { label: "No", to: "roth-vs-traditional" }]
		},
		"moderate-interest-methods": {
			phase: 3,
			title: "Evaluate the merits of the \"Avalanche\" and \"Snowball\" methods and their advantages in your personal financial/psychological situation and apply accordingly to pay off these debts.",
			detail: "",
			links: [{ label: "Next", to: "moderate-interest-debt" }]
		},
		"roth-vs-traditional": {
			phase: 4,
			title: "Evaluate the merits of a Roth vs. Traditional IRA in the context of your personal financial situation and max the yearly contributions accordingly.",
			detail: "",
			links: [{ label: "Next", to: "large-purchases" }]
		},
		"large-purchases": {
			phase: 4,
			title: "Are you expecting any large, <em>required</em> purchases or personal investments in the near future?",
			detail: "(College, professional certifications, a car so you can get to work, etc.)",
			links: [{ label: "Yes", to: "save-for-purchases" }, { label: "No", to: "saving-15" }]
		},
		"save-for-purchases": {
			phase: 4,
			title: "Save the amount needed for these expenses in a savings or checking account.",
			detail: "",
			links: [{ label: "Next", to: "saving-15" }]
		},
		"saving-15": {
			phase: 5,
			title: "Are you currently saving <em>at least</em> 15% of your pre-tax income for retirement?",
			detail: "(Total contributions to all retirement accounts; note that you may need to save more if you are behind on retirement savings.)",
			links: [{ label: "Yes", to: "hsa" }, { label: "No", to: "employer-plan" }]
		},
		"employer-plan": {
			phase: 5,
			title: "Does your employer offer a 401(k), 403(b), or similar retirement plan into which you could save more money?",
			detail: "",
			links: [{ label: "Yes", to: "increase-contributions" }, { label: "No", to: "self-employed" }]
		},
		"increase-contributions": {
			phase: 5,
			title: "Increase contributions until you have reached 15% pre-tax income being saved for retirement.",
			detail: "",
			links: [{ label: "Next", to: "saving-15" }]
		},
		"self-employed": {
			phase: 5,
			title: "If self-employed, contribute to an Individual 401(k), SEP-IRA, or SIMPLE IRA to reach 15% pre-tax income saved; if not self-employed, contribute to a taxable account to reach this goal.",
			detail: "",
			links: [{ label: "Next", to: "saving-15" }]
		},
		"hsa": {
			phase: 6,
			title: "Do you have a qualified high-deductible health plan and are thus eligible for an investable HSA?",
			detail: "",
			links: [{ label: "Yes", to: "max-hsa" }, { label: "No", to: "children-college" }]
		},
		"max-hsa": {
			phase: 6,
			title: "Max yearly HSA contributions",
			detail: "",
			links: [{ label: "Next", to: "children-college" }]
		},
		"children-college": {
			phase: 6,
			title: "Do you have children and wish to help pay for some or all of their college expenses?",
			detail: "",
			links: [{ label: "Yes", to: "college-savings" }, { label: "No", to: "options" }]
		},
		"college-savings": {
			phase: 6,
			title: "Evaluate available savings/investment options, such as a 529 plan, and contribute accordingly.",
			detail: "",
			links: [{ label: "Next", to: "options" }]
		},
		"options": {
			phase: 6,
			title: "At this point, you have some options on how to proceed, and it is completely up to you and your personal goals and desires.",
			detail: "",
			links: [{ label: "Retire early", to: "retire-early" }, { label: "More immediate goals", to: "immediate-goals" }]
		},
		"retire-early": {
			phase: 6,
			title: "Would you like to retire early?",
			detail: "",
			links: [{ label: "Yes", to: "max-out" }, { label: "No", to: "options" }]
		},
		"max-out": {
			phase: 6,
			title: "Max out 401(k), 403(b), or other employer sponsored account, consider the \"mega backdoor Roth IRA\", then use a taxable account.",
			detail: "",
			links: []
		},
		"immediate-goals": {
			phase: 6,
			title: "Do you have more immediate goals?",
			detail: "",
			links: [{ label: "Yes", to: "goal-savings" }, { label: "No", to: "options" }]
		},
		"goal-savings": {
			phase: 6,
			title: "Use savings for goals sooner than 3-5 years, a conservative mix of stocks and bonds for goals more than 3-5 years away.",
			detail: "(Common examples include down payments for homes, saving for vehicles, paying down a mortgage, and vacation funds.)",
			links: []
		}
	}
};
