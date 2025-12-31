import fs from "fs";
import { Parser } from "htmlparser2";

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

const stream = fs.createReadStream("test1.html", { encoding: "utf8" });

stream.on("data", chunk => {
  parser.write(chunk);
});

stream.on("end", () => {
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

  const output = {
    headers: headers,
    rows: data,
    rawRows: rows
  };

  console.log(JSON.stringify(output, null, 2));
});

stream.on("error", err => {
  console.error("File read error:", err);
});