import React from 'react';

const Info = () => {
    const features = [
        {
            title: "Reachability Analysis",
            description: "Automatically determines if a vulnerability is actually reachable in your code execution path.",
            icon: "🎯"
        },
        {
            title: "Noise Reduction",
            description: "Filters out false positives caused by version mismatches or dev-only dependencies.",
            icon: "🔇"
        },
        {
            title: "AI-Powered Insights",
            description: "Leverages LLMs to provide context-aware remediation steps and security impact analysis.",
            icon: "🤖"
        },
        {
            title: "HTML Report Support",
            description: "Accepts OWASP Dependency-Check reports in HTML format for detailed summary analysis.",
            icon: "📄"
        }
    ];

    const howItWorks = [
        {
            step: 1,
            title: "Upload Report",
            description: "Upload your OWASP Dependency-Check report in HTML format."
        },
        {
            step: 2,
            title: "Provide Context",
            description: "Optionally add your dependency manifest (package.json, pom.xml) for better accuracy."
        },
        {
            step: 3,
            title: "Reachability Check",
            description: "Our engine analyzes the manifest and report to identify reachable vulnerabilities."
        },
        {
            step: 4,
            title: "AI Analysis",
            description: "The AI summarizes findings and provides actionable recommendations."
        },
        {
            step: 5,
            title: "Export Results",
            description: "Download the refined vulnerability report in PDF, HTML, or JSON format."
        }
    ];

    return (
        <div className="info-page fade-in">
            <section className="info-section">
                <h2 className="section-title">✨ Key Features</h2>
                <div className="features-grid">
                    {features.map((feature, index) => (
                        <div key={index} className="feature-card">
                            <div className="feature-icon">{feature.icon}</div>
                            <h3 className="feature-title">{feature.title}</h3>
                            <p className="feature-description">{feature.description}</p>
                        </div>
                    ))}
                </div>
            </section>

            <section className="info-section">
                <h2 className="section-title">🔍 How It Works</h2>
                <div className="steps-container">
                    {howItWorks.map((item, index) => (
                        <div key={index} className="step-item">
                            <div className="step-number">{item.step}</div>
                            <div className="step-content">
                                <h3 className="step-title">{item.title}</h3>
                                <p className="step-description">{item.description}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </section>
        </div>
    );
};

export default Info;
