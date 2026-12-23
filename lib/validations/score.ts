import { z } from "zod";
import {
  FINGERING_SYSTEMS,
  KEY_SIGNATURE_VALUES,
  NOTE_VALUES,
  TIME_SIGNATURE_VALUES,
} from "../editor/types.ts";
import { TUPLET_RATIOS } from "../editor/tuplets.ts";

const noteValueSchema = z.enum(NOTE_VALUES);
const durationSchema = z.enum(["1", "1/2", "1/4", "1/8", "1/16", "1/32"]);
const keySignatureSchema = z.enum(KEY_SIGNATURE_VALUES);
const fingeringSystemSchema = z.enum(FINGERING_SYSTEMS);
const timeSignatureSchema = z.enum(TIME_SIGNATURE_VALUES);
const skinSchema = z.enum(["white", "light-beige", "light-blue"]);
const instrumentTypeSchema = z.enum(["12-hole", "6-hole"]);
const barlineTypeSchema = z.enum(["single", "double", "final", "repeat-start", "repeat-end"]);
const dynamicMarkSchema = z.enum(["p", "mp", "mf", "f"]);
const ornamentMarkSchema = z.enum(["upper-mordent", "lower-mordent"]);

export const scoreSettingsSchema = z.object({
  instrumentType: instrumentTypeSchema.default("12-hole"),
  keySignature: keySignatureSchema.default("C"),
  fingeringKey: fingeringSystemSchema.optional(),
  timeSignature: timeSignatureSchema.default("4/4"),
  tempo: z.number().min(40).max(300).default(120),
  showTempo: z.boolean().optional().default(true),
  skin: skinSchema.default("white"),
  showLyrics: z.boolean().optional().default(false),
  showFingering: z.boolean().optional().default(false),
});

const noteSchema = z.object({
  id: z.string().min(1),
  type: z.literal("note"),
  value: noteValueSchema,
  duration: durationSchema,
  hasHighDot: z.boolean().optional(),
  hasLowDot: z.boolean().optional(),
  hasAugmentationDot: z.boolean().optional(),
  lyrics: z.string().optional(),
});

const restSchema = z.object({
  id: z.string().min(1),
  type: z.literal("rest"),
  value: z.literal("0"),
  duration: durationSchema,
  hasAugmentationDot: z.boolean().optional(),
  restGroup: z.enum(["full", "half"]).optional(),
});

const extensionSchema = z.object({
  id: z.string().min(1),
  type: z.literal("extension"),
  value: z.literal("-"),
  duration: durationSchema,
});

const barlineSchema = z.object({
  id: z.string().min(1),
  type: z.literal("barline"),
  value: z.literal("|"),
  barlineType: barlineTypeSchema.optional(),
});

const scoreElementSchema = z.discriminatedUnion("type", [
  noteSchema,
  restSchema,
  extensionSchema,
  barlineSchema,
]);

const v2MeasureSchema = z.object({
  id: z.string().min(1),
  elements: z.array(scoreElementSchema).default([]),
});

const legacyMeasureSchema = z.array(z.any());
const measureSchema = z.union([v2MeasureSchema, legacyMeasureSchema]);

const beamSchema = z.object({
  id: z.string().min(1),
  startMeasureIndex: z.number().int().nonnegative(),
  startNoteIndex: z.number().int().nonnegative(),
  endMeasureIndex: z.number().int().nonnegative(),
  endNoteIndex: z.number().int().nonnegative(),
  level: z.number().int().min(1).max(3),
});

const tieSchema = z.object({
  id: z.string().min(1),
  startMeasureIndex: z.number().int().nonnegative(),
  startNoteIndex: z.number().int().nonnegative(),
  endMeasureIndex: z.number().int().nonnegative(),
  endNoteIndex: z.number().int().nonnegative(),
});

const tupletGroupSchema = z.object({
  id: z.string().min(1),
  startMeasureIndex: z.number().int().nonnegative(),
  startNoteIndex: z.number().int().nonnegative(),
  endMeasureIndex: z.number().int().nonnegative(),
  endNoteIndex: z.number().int().nonnegative(),
  actualNotes: z.number().int().nonnegative(),
  normalNotes: z.number().int().nonnegative(),
}).superRefine((group, context) => {
  if (!TUPLET_RATIOS.some(
    (ratio) => ratio.actualNotes === group.actualNotes && ratio.normalNotes === group.normalNotes
  )) {
    context.addIssue({
      code: 'custom',
      path: ['actualNotes'],
      message: '连音组暂只支持三连音（3:2）和二连音（2:3）',
    });
  }
  if (group.startMeasureIndex !== group.endMeasureIndex) {
    context.addIssue({
      code: 'custom',
      path: ['endMeasureIndex'],
      message: '一个连音组必须位于同一个小节',
    });
  }
  if (group.endNoteIndex < group.startNoteIndex) {
    context.addIssue({
      code: 'custom',
      path: ['endNoteIndex'],
      message: '连音组的结束位置不能早于开始位置',
    });
  } else if (group.endNoteIndex - group.startNoteIndex + 1 !== group.actualNotes) {
    context.addIssue({
      code: 'custom',
      path: ['actualNotes'],
      message: '连音组包含的元素数量与 actualNotes 不一致',
    });
  }
});

const lyricSchema = z.object({
  measureIndex: z.number().int().nonnegative(),
  noteIndex: z.number().int().nonnegative(),
  line: z.union([z.literal(1), z.literal(2)]).optional().default(1),
  text: z.string(),
});

const expressionBaseSchema = z.object({
  id: z.string().min(1),
  measureIndex: z.number().int().nonnegative(),
  noteIndex: z.number().int().nonnegative(),
});

const dynamicExpressionSchema = expressionBaseSchema.extend({
  type: z.literal("dynamic"),
  value: dynamicMarkSchema,
});

const breathExpressionSchema = expressionBaseSchema.extend({
  type: z.literal("breath"),
  value: z.literal("breath"),
});

const ornamentExpressionSchema = expressionBaseSchema.extend({
  type: z.literal("ornament"),
  value: ornamentMarkSchema,
});

const expressionSchema = z.discriminatedUnion("type", [
  dynamicExpressionSchema,
  breathExpressionSchema,
  ornamentExpressionSchema,
]);

const scoreSectionSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(12),
  anchor: z.object({
    measureId: z.string().min(1),
    beforeElementId: z.string().min(1).nullable(),
  }),
});

const scoreTonalityChangeSchema = z.object({
  id: z.string().min(1),
  anchor: z.object({
    measureId: z.string().min(1),
    beforeElementId: z.string().min(1).nullable(),
    afterElementId: z.string().min(1).optional(),
  }),
  keySignature: keySignatureSchema,
  fingeringKey: fingeringSystemSchema.optional(),
});

const scoreDocumentBaseSchema = z.object({
  version: z.string().default("1.0"),
  scoreId: z.string().optional(),
  ownerUserId: z.string().optional(),
  title: z.string().min(1).max(200).default("Untitled score"),
  producer: z.string().max(120).default("www.ocarinana.com"),
  lyricist: z.string().max(120).optional().default(""),
  composer: z.string().max(120).optional().default(""),
  additionalInfo: z.string().max(200).optional().default(""),
  measures: z.array(measureSchema).default([[]]),
  ties: z.array(tieSchema).default([]),
  beams: z.array(beamSchema).default([]),
  tupletGroups: z.array(tupletGroupSchema).default([]),
  expressions: z.array(expressionSchema).default([]),
  lyrics: z.array(lyricSchema).default([]),
  sections: z.array(scoreSectionSchema).default([]),
  playbackOrder: z.array(z.string().min(1)).default([]),
  keyChanges: z.array(scoreTonalityChangeSchema).default([]),
  settings: scoreSettingsSchema.default({
    keySignature: "C",
    instrumentType: "12-hole",
    timeSignature: "4/4",
    tempo: 120,
    showTempo: true,
    skin: "white",
    showLyrics: false,
    showFingering: false,
  }),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

function validateSectionReferences(
  data: z.infer<typeof scoreDocumentBaseSchema>,
  context: z.RefinementCtx
) {
  const measureById = new Map(
    data.measures.flatMap((measure) => (
      Array.isArray(measure) ? [] : [[measure.id, measure] as const]
    ))
  );
  const sectionIds = new Set<string>();
  const sectionLabels = new Set<string>();
  const sectionAnchors = new Set<string>();

  data.sections.forEach((section, index) => {
    const normalizedLabel = section.label.toLocaleLowerCase();
    const anchorKey = `${section.anchor.measureId}:${section.anchor.beforeElementId ?? '$end'}`;

    if (sectionIds.has(section.id)) {
      context.addIssue({
        code: 'custom',
        path: ['sections', index, 'id'],
        message: '段落 ID 不能重复',
      });
    }
    if (sectionLabels.has(normalizedLabel)) {
      context.addIssue({
        code: 'custom',
        path: ['sections', index, 'label'],
        message: '段落标签不能重复',
      });
    }
    if (sectionAnchors.has(anchorKey)) {
      context.addIssue({
        code: 'custom',
        path: ['sections', index, 'anchor'],
        message: '同一位置只能设置一个段落',
      });
    }

    const measure = measureById.get(section.anchor.measureId);
    if (!measure) {
      context.addIssue({
        code: 'custom',
        path: ['sections', index, 'anchor', 'measureId'],
        message: '段落锚定的小节不存在',
      });
    } else if (
      section.anchor.beforeElementId !== null &&
      !measure.elements.some((element) => element.id === section.anchor.beforeElementId)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['sections', index, 'anchor', 'beforeElementId'],
        message: '段落锚定的乐谱元素不存在',
      });
    }

    sectionIds.add(section.id);
    sectionLabels.add(normalizedLabel);
    sectionAnchors.add(anchorKey);
  });

  data.playbackOrder.forEach((sectionId, index) => {
    if (!sectionIds.has(sectionId)) {
      context.addIssue({
        code: 'custom',
        path: ['playbackOrder', index],
        message: '演奏顺序引用了不存在的段落',
      });
    }
  });

  const keyChangeIds = new Set<string>();
  const keyChangeAnchors = new Set<string>();
  data.keyChanges.forEach((change, index) => {
    const anchorKey = change.anchor.afterElementId
      ? `${change.anchor.measureId}:after:${change.anchor.afterElementId}`
      : `${change.anchor.measureId}:${change.anchor.beforeElementId ?? '$end'}`;

    if (keyChangeIds.has(change.id)) {
      context.addIssue({
        code: 'custom',
        path: ['keyChanges', index, 'id'],
        message: '调性切换 ID 不能重复',
      });
    }
    if (keyChangeAnchors.has(anchorKey)) {
      context.addIssue({
        code: 'custom',
        path: ['keyChanges', index, 'anchor'],
        message: '同一位置只能设置一个调性切换',
      });
    }

    const measure = measureById.get(change.anchor.measureId);
    if (!measure) {
      context.addIssue({
        code: 'custom',
        path: ['keyChanges', index, 'anchor', 'measureId'],
        message: '调性切换锚定的小节不存在',
      });
    } else if (change.anchor.afterElementId) {
      if (change.anchor.beforeElementId !== null) {
        context.addIssue({
          code: 'custom',
          path: ['keyChanges', index, 'anchor'],
          message: '调性切换锚点不能同时指定 beforeElementId 和 afterElementId',
        });
      }
      if (!measure.elements.some((element) => element.id === change.anchor.afterElementId)) {
        context.addIssue({
          code: 'custom',
          path: ['keyChanges', index, 'anchor', 'afterElementId'],
          message: '调性切换锚定的乐谱元素不存在',
        });
      }
    } else if (change.anchor.beforeElementId === null) {
      context.addIssue({
        code: 'custom',
        path: ['keyChanges', index, 'anchor', 'beforeElementId'],
        message: '调性切换锚点不能为空',
      });
    } else if (
      !measure.elements.some((element) => element.id === change.anchor.beforeElementId)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['keyChanges', index, 'anchor', 'beforeElementId'],
        message: '调性切换锚定的乐谱元素不存在',
      });
    }

    keyChangeIds.add(change.id);
    keyChangeAnchors.add(anchorKey);
  });

  const tupletIds = new Set<string>();
  const tupletPositions = new Set<string>();
  data.tupletGroups.forEach((group, index) => {
    if (tupletIds.has(group.id)) {
      context.addIssue({
        code: 'custom',
        path: ['tupletGroups', index, 'id'],
        message: '连音组 ID 不能重复',
      });
    }
    tupletIds.add(group.id);

    const measure = data.measures[group.startMeasureIndex];
    if (!measure || Array.isArray(measure)) {
      context.addIssue({
        code: 'custom',
        path: ['tupletGroups', index, 'startMeasureIndex'],
        message: '连音组引用的小节不存在',
      });
      return;
    }

    if (group.endNoteIndex < group.startNoteIndex) return;
    for (let noteIndex = group.startNoteIndex; noteIndex <= group.endNoteIndex; noteIndex += 1) {
      const element = measure.elements[noteIndex];
      if (!element || (element.type !== 'note' && element.type !== 'rest')) {
        context.addIssue({
          code: 'custom',
          path: ['tupletGroups', index, 'startNoteIndex'],
          message: '连音组只能包含音符或休止符',
        });
        continue;
      }
      const key = `${group.startMeasureIndex}:${noteIndex}`;
      if (tupletPositions.has(key)) {
        context.addIssue({
          code: 'custom',
          path: ['tupletGroups', index],
          message: '同一个音符不能属于两个连音组',
        });
      } else {
        tupletPositions.add(key);
      }
    }
  });
}

export const scoreDocumentSchema = scoreDocumentBaseSchema.superRefine(validateSectionReferences);

export const createScoreSchema = scoreDocumentBaseSchema.partial({
  scoreId: true,
  ownerUserId: true,
  createdAt: true,
  updatedAt: true,
}).superRefine(validateSectionReferences);

export const updateScoreSchema = scoreDocumentSchema;

export type ScoreDocument = z.infer<typeof scoreDocumentSchema>;
export type ScoreSettings = z.infer<typeof scoreSettingsSchema>;
export type CreateScoreInput = z.infer<typeof createScoreSchema>;
export type UpdateScoreInput = z.infer<typeof updateScoreSchema>;
