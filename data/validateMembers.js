import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_OUTPUT_PATHS,
  DEFAULT_SOURCE_PATHS,
  readJsonFile,
} from './buildCanonicalMembers.js';
import { buildCanonicalValidationReport } from './schemaValidation.js';

const __filename = fileURLToPath(import.meta.url);

export async function validateMembers({
  canonicalMembersPath = DEFAULT_OUTPUT_PATHS.canonicalMembers,
  validationReportPath = DEFAULT_OUTPUT_PATHS.validationReport,
  sourcePaths = DEFAULT_SOURCE_PATHS,
} = {}) {
  const canonicalMembers = await readJsonFile(canonicalMembersPath);
  const sourcePayloads = await readSourcePayloads(sourcePaths);
  const validationReport = buildCanonicalValidationReport(
    canonicalMembers,
    sourcePayloads,
    sourcePaths
  );

  await mkdir(path.dirname(validationReportPath), { recursive: true });
  await writeFile(validationReportPath, `${JSON.stringify(validationReport, null, 2)}\n`, 'utf8');

  return {
    canonicalMembersPath,
    validationReportPath,
    validationReport,
  };
}

async function readSourcePayloads(sourcePaths) {
  const [fanQuest, penlight, ticketGenerator, mbtiGemini, mbtiChatgptRaw] = await Promise.all([
    readOptionalJsonFile(sourcePaths.fanQuest, []),
    readOptionalJsonFile(sourcePaths.penlight, []),
    readOptionalJsonFile(sourcePaths.ticketGenerator, []),
    readOptionalJsonFile(sourcePaths.mbtiGemini, []),
    readOptionalJsonFile(sourcePaths.mbtiChatgpt, { members: [] }),
  ]);

  return {
    fanQuest,
    penlight,
    ticketGenerator,
    mbtiGemini,
    mbtiChatgpt: Array.isArray(mbtiChatgptRaw?.members) ? mbtiChatgptRaw.members : [],
  };
}

async function readOptionalJsonFile(filePath, fallbackValue) {
  try {
    return await readJsonFile(filePath);
  } catch {
    return fallbackValue;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  validateMembers()
    .then(({ validationReportPath, validationReport }) => {
      console.log(
        JSON.stringify(
          {
            validationReportPath,
            acceptancePassed: validationReport.acceptance.passed,
            blockingIssueCount: validationReport.acceptance.blockingIssueCount,
            warningCount: validationReport.acceptance.warningCount,
            canonicalCount: validationReport.summary.canonicalCount,
            validCount: validationReport.summary.validCount,
            invalidCount: validationReport.summary.invalidCount,
            runtimeValidCount: validationReport.summary.runtimeValidCount,
            runtimeInvalidCount: validationReport.summary.runtimeInvalidCount,
            projectionValidCount: validationReport.summary.projectionValidCount,
            projectionInvalidCount: validationReport.summary.projectionInvalidCount,
          },
          null,
          2
        )
      );
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
