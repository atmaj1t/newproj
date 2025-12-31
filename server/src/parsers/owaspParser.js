import xml2js from 'xml2js';
import { Parser } from 'htmlparser2';
import { mapCvssToSeverity } from '../utils/severityMapper.js';

/**
 * Parse OWASP Dependency-Check report (JSON or XML format)
 * @param {string} content - File content
 * @param {string} filename - Original filename for format detection
 * @returns {Object} Normalized vulnerability data
 */
export async function parseOwaspReport(content, filename) {
    try {
        const lowerName = filename.toLowerCase();
        const trimmed = content.trim();
        const isHtml = lowerName.endsWith('.html') || lowerName.endsWith('.htm') || trimmed.toLowerCase().startsWith('<!doctype html') || trimmed.toLowerCase().startsWith('<html');

        if (isHtml) {
            return parseHtmlReport(content);
        }

        throw new Error('Only HTML format OWASP reports are supported.');
    } catch (err) {
        throw new Error(`Unable to parse OWASP report "${filename}": ${err.message}`);
    }
}

/**
 * Parse OWASP JSON report
 */
function parseJsonReport(content) {
    const data = JSON.parse(content);
    const vulnerabilities = [];

    // Handle different JSON structures
    const dependencies = data.dependencies || data.dependency || [];

    for (const dep of dependencies) {
        const depName = dep.fileName || dep.name || 'Unknown';
        const depVersion = extractVersion(dep);
        const vulns = dep.vulnerabilities || [];

        for (const vuln of vulns) {
            const cvssScore = extractCvssScore(vuln);

            vulnerabilities.push({
                cveId: vuln.name || vuln.cve || vuln.id || 'Unknown',
                dependency: depName,
                version: depVersion,
                reportedVersion: depVersion,
                cvssScore: cvssScore,
                severity: mapCvssToSeverity(cvssScore),
                description: vuln.description || '',
                references: extractReferences(vuln),
                source: vuln.source || 'NVD',
                vulnerableSoftware: vuln.vulnerableSoftware || [],
                filePath: dep.filePath || dep.path || ''
            });
        }
    }

    return {
        vulnerabilities,
        scanInfo: {
            reportDate: data.reportDate || data.scanInfo?.analysisTimestamp || new Date().toISOString(),
            engineVersion: data.version || data.scanInfo?.engineVersion || 'Unknown',
            dataSource: data.scanInfo?.dataSource || 'NVD'
        },
        projectInfo: {
            name: data.projectInfo?.name || 'Unknown Project',
            reportFormat: 'JSON'
        }
    };
}

/**
 * Parse OWASP XML report
 */
async function parseXmlReport(content) {
    const parser = new xml2js.Parser({
        explicitArray: false,
        ignoreAttrs: false,
        mergeAttrs: true
    });

    const data = await parser.parseStringPromise(content);
    const vulnerabilities = [];

    // Navigate XML structure
    const analysis = data.analysis || data;
    const dependencies = analysis.dependencies?.dependency || [];
    const depArray = Array.isArray(dependencies) ? dependencies : [dependencies];

    for (const dep of depArray) {
        if (!dep) continue;

        const depName = dep.fileName || dep.name || 'Unknown';
        const depVersion = extractVersionFromXml(dep);

        const vulns = dep.vulnerabilities?.vulnerability || [];
        const vulnArray = Array.isArray(vulns) ? vulns : [vulns];

        for (const vuln of vulnArray) {
            if (!vuln) continue;

            const cvssScore = extractCvssScoreFromXml(vuln);

            vulnerabilities.push({
                cveId: vuln.name || vuln.cve || 'Unknown',
                dependency: depName,
                version: depVersion,
                reportedVersion: depVersion,
                cvssScore: cvssScore,
                severity: mapCvssToSeverity(cvssScore),
                description: vuln.description || '',
                references: extractReferencesFromXml(vuln),
                source: vuln.source || 'NVD',
                vulnerableSoftware: extractVulnerableSoftwareFromXml(vuln),
                filePath: dep.filePath || ''
            });
        }
    }

    // Extract scan info
    const scanInfo = analysis.scanInfo || {};
    const projectInfo = analysis.projectInfo || {};

    return {
        vulnerabilities,
        scanInfo: {
            reportDate: scanInfo.analysisTimestamp || new Date().toISOString(),
            engineVersion: scanInfo.engineVersion || 'Unknown',
            dataSource: 'NVD'
        },
        projectInfo: {
            name: projectInfo.name || 'Unknown Project',
            reportFormat: 'XML'
        }
    };
}

/**
 * Parse OWASP HTML report - Extract summary table using htmlparser2
 * Based on test.js logic
 */
function parseHtmlReport(content) {
    let inSummaryTable = false;
    let depth = 0;
    let currentRow = [];
    let rows = [];
    let currentCell = "";
    let inCell = false;

    const parser = new Parser(
        {
            onopentag(name, attrs) {
                if (name === "table" && attrs.id === "summaryTable") {
                    inSummaryTable = true;
                    depth = 1;
                } else if (inSummaryTable) {
                    depth++;
                    if (name === "td" || name === "th") {
                        inCell = true;
                        currentCell = "";
                    }
                }
            },

            ontext(text) {
                if (inSummaryTable && inCell) {
                    currentCell += text;
                }
            },

            onclosetag(name) {
                if (inSummaryTable) {
                    if (name === "td" || name === "th") {
                        inCell = false;
                        currentRow.push(currentCell.replace(/\s+/g, " ").trim());
                        currentCell = "";
                    } else if (name === "tr" && currentRow.length > 0) {
                        rows.push([...currentRow]);
                        currentRow = [];
                    }

                    depth--;
                    if (depth === 0) {
                        parser.end();
                        inSummaryTable = false;
                    }
                }
            }
        },
        { decodeEntities: true }
    );

    parser.write(content);
    parser.end();

    // Convert to JSON with headers
    const headers = rows[0] || [];
    const data = rows.slice(1).map(row => {
        const obj = {};
        headers.forEach((header, index) => {
            obj[header] = row[index] || "";
        });
        return obj;
    });

    const summaryTableJson = {
        headers: headers,
        rows: data,
        rawRows: rows
    };

    // Populate vulnerabilities array from summary table for false positive detector compatibility
    // Find column indices (case-insensitive matching)
    const findColumnIndex = (possibleNames) => {
        for (const name of possibleNames) {
            const index = headers.findIndex(h =>
                h && h.toLowerCase().includes(name.toLowerCase())
            );
            if (index >= 0) return index;
        }
        return -1;
    };

    const depIndex = findColumnIndex(['dependency', 'dependencies', 'package']);
    const vulnIndex = findColumnIndex(['vulnerability', 'vulnerabilities', 'cve', 'vulnerability ids', 'vulnerability&nbsp;ids']);
    const severityIndex = findColumnIndex(['severity', 'risk', 'level']);
    const evidenceIndex = findColumnIndex(['evidence', 'evidences', 'count', 'evidence count', 'number of evidences']);

    const vulnerabilities = [];
    for (const row of data) {
        // Skip empty rows
        if (!row || (Array.isArray(row) && row.length === 0)) continue;

        // Extract data from row (handle both object and array formats)
        let packageName = '';
        let vulnerabilityName = '';
        let severity = '';
        let evidenceCount = 0;

        if (Array.isArray(row)) {
            // Array format - use indices
            packageName = (row[depIndex] || '').trim();
            vulnerabilityName = (row[vulnIndex] || '').trim();
            severity = (row[severityIndex] || '').trim();
            const evidenceStr = (row[evidenceIndex] || '').trim();
            evidenceCount = parseInt(evidenceStr) || 0;
        } else {
            // Object format - use header keys
            packageName = (row[headers[depIndex]] || row['Dependency'] || row['dependency'] || '').trim();
            vulnerabilityName = (row[headers[vulnIndex]] || row['Vulnerability IDs'] || row['Vulnerability&nbsp;IDs'] || row['vulnerability'] || '').trim();
            severity = (row[headers[severityIndex]] || row['Severity'] || row['severity'] || '').trim();
            const evidenceStr = (row[headers[evidenceIndex]] || row['Evidence Count'] || row['evidence count'] || row['# of Evidences'] || '').trim();
            evidenceCount = parseInt(evidenceStr) || 0;
        }

        // Skip if package name is missing
        if (!packageName) continue;

        // Extract CVE IDs from vulnerability name field
        const cveRegex = /CVE-\d{4}-\d+/gi;
        const cveMatches = vulnerabilityName.match(cveRegex);
        const cveIds = cveMatches ? [...new Set(cveMatches.map(m => m.toUpperCase()))] : [];

        // Normalize severity
        const normalizedSeverity = normalizeSeverityForParser(severity);
        const cvssScore = mapSeverityToCvssForParser(normalizedSeverity);

        // Create vulnerability entry for each CVE ID, or one entry if no CVE IDs
        if (cveIds.length > 0) {
            for (const cveId of cveIds) {
                vulnerabilities.push({
                    cveId: cveId,
                    dependency: packageName,
                    version: 'Unknown', // Not available in summary table
                    reportedVersion: 'Unknown',
                    cvssScore: cvssScore,
                    severity: normalizedSeverity,
                    description: `${normalizedSeverity} severity vulnerability detected in ${packageName}. CVE: ${cveId}. Evidence count: ${evidenceCount}.`,
                    references: [],
                    source: 'NVD',
                    vulnerableSoftware: [],
                    filePath: '',
                    vulnerabilityName: vulnerabilityName,
                    evidenceCount: evidenceCount
                });
            }
        } else {
            // No CVE ID found, use vulnerability name as identifier
            vulnerabilities.push({
                cveId: vulnerabilityName || 'Unknown',
                dependency: packageName,
                version: 'Unknown',
                reportedVersion: 'Unknown',
                cvssScore: cvssScore,
                severity: normalizedSeverity,
                description: `${normalizedSeverity} severity vulnerability detected in ${packageName}. Evidence count: ${evidenceCount}.`,
                references: [],
                source: 'NVD',
                vulnerableSoftware: [],
                filePath: '',
                vulnerabilityName: vulnerabilityName,
                evidenceCount: evidenceCount
            });
        }
    }

    // Return structure compatible with existing code
    return {
        summaryTableJson: summaryTableJson,
        vulnerabilities: vulnerabilities, // Populated for false positive detector
        scanInfo: {
            reportDate: new Date().toISOString(),
            engineVersion: 'Unknown',
            dataSource: 'NVD'
        },
        projectInfo: {
            name: 'Unknown Project',
            reportFormat: 'HTML'
        }
    };
}

/**
 * Normalize severity string to standard format (for parser)
 */
function normalizeSeverityForParser(severity) {
    if (!severity) return 'UNKNOWN';

    const upper = severity.toUpperCase().trim();

    // Map common variations
    if (upper.includes('CRITICAL') || upper.includes('CRIT')) return 'CRITICAL';
    if (upper.includes('HIGH')) return 'HIGH';
    if (upper.includes('MEDIUM') || upper.includes('MED')) return 'MEDIUM';
    if (upper.includes('LOW')) return 'LOW';

    return 'UNKNOWN';
}

/**
 * Map severity to approximate CVSS score (for parser)
 */
function mapSeverityToCvssForParser(severity) {
    const severityMap = {
        'CRITICAL': 9.5,
        'HIGH': 8.0,
        'MEDIUM': 5.5,
        'LOW': 3.0,
        'UNKNOWN': 0
    };
    return severityMap[severity.toUpperCase()] || 0;
}

/**
 * Extract version from JSON dependency
 */
function extractVersion(dep) {
    if (dep.version) return dep.version;

    // Try to extract from filename
    const fileName = dep.fileName || dep.name || '';
    const versionMatch = fileName.match(/[-_](\d+\.\d+(?:\.\d+)?(?:[-.][\w.]+)?)/);
    return versionMatch ? versionMatch[1] : 'Unknown';
}

/**
 * Extract version from XML dependency
 */
function extractVersionFromXml(dep) {
    if (dep.version) return dep.version;

    // Check identifiers
    const identifiers = dep.identifiers?.identifier || [];
    const idArray = Array.isArray(identifiers) ? identifiers : [identifiers];

    for (const id of idArray) {
        if (id && id.name) {
            const versionMatch = id.name.match(/:(\d+\.\d+(?:\.\d+)?(?:[-.][\w.]+)?)/);
            if (versionMatch) return versionMatch[1];
        }
    }

    // Try filename
    const fileName = dep.fileName || '';
    const versionMatch = fileName.match(/[-_](\d+\.\d+(?:\.\d+)?(?:[-.][\w.]+)?)/);
    return versionMatch ? versionMatch[1] : 'Unknown';
}

/**
 * Extract CVSS score from JSON vulnerability
 */
function extractCvssScore(vuln) {
    // Try CVSSv3 first
    if (vuln.cvssv3?.baseScore) return parseFloat(vuln.cvssv3.baseScore);
    if (vuln.cvssV3?.baseScore) return parseFloat(vuln.cvssV3.baseScore);

    // Fall back to CVSSv2
    if (vuln.cvssv2?.score) return parseFloat(vuln.cvssv2.score);
    if (vuln.cvssV2?.score) return parseFloat(vuln.cvssV2.score);

    // Direct score
    if (vuln.cvssScore) return parseFloat(vuln.cvssScore);
    if (vuln.score) return parseFloat(vuln.score);

    return 0;
}

/**
 * Extract CVSS score from XML vulnerability
 */
function extractCvssScoreFromXml(vuln) {
    // Try CVSSv3 first
    if (vuln.cvssv3?.baseScore) return parseFloat(vuln.cvssv3.baseScore);
    if (vuln.cvssV3?.baseScore) return parseFloat(vuln.cvssV3.baseScore);

    // Fall back to CVSSv2
    if (vuln.cvssv2?.score) return parseFloat(vuln.cvssv2.score);
    if (vuln.cvssV2?.score) return parseFloat(vuln.cvssV2.score);

    // Check severity attribute
    if (vuln.severity) {
        const severityMap = { LOW: 3.0, MEDIUM: 5.5, HIGH: 8.0, CRITICAL: 9.5 };
        return severityMap[vuln.severity.toUpperCase()] || 5.0;
    }

    return 0;
}

/**
 * Extract references from JSON vulnerability
 */
function extractReferences(vuln) {
    const refs = vuln.references || [];
    if (Array.isArray(refs)) {
        return refs.map(r => r.url || r.source || r).filter(Boolean);
    }
    return [];
}

/**
 * Extract references from XML vulnerability
 */
function extractReferencesFromXml(vuln) {
    const refs = vuln.references?.reference || [];
    const refArray = Array.isArray(refs) ? refs : [refs];
    return refArray.map(r => r?.url || r?.source || r).filter(Boolean);
}

/**
 * Extract vulnerable software from XML
 */
function extractVulnerableSoftwareFromXml(vuln) {
    const software = vuln.vulnerableSoftware?.software || [];
    const softArray = Array.isArray(software) ? software : [software];
    return softArray.filter(Boolean);
}
