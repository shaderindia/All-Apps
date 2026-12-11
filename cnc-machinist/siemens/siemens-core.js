(function (root) {
  'use strict';

  const OPERATIONS = new Set(['rough', 'rough_only', 'finish_only', 'facing']);
  const TURN_TYPES = new Set(['od', 'id']);

  function number(value, label, options = {}) {
    const result = Number(value);
    const min = options.min == null ? 0 : options.min;
    if (!Number.isFinite(result) || (options.allowZero ? result < min : result <= min)) {
      throw new Error(`${label} must be ${options.allowZero ? 'zero or greater' : 'greater than zero'}.`);
    }
    return result;
  }

  function cycle95Variant(operation, turnType) {
    if (!OPERATIONS.has(operation) || operation === 'facing') throw new Error('CYCLE95 is not used for a facing-only operation.');
    if (!TURN_TYPES.has(turnType)) throw new Error('Choose OD or ID turning.');
    const base = operation === 'rough_only' ? 1 : operation === 'finish_only' ? 5 : 9;
    return base + (turnType === 'id' ? 2 : 0);
  }

  // Front-edge feature on the finished contour: diameter change (dx) and axial length (dz).
  function leadCornerGeometry(leadCorner) {
    if (leadCorner === 'chamfer') return {dx:3, dz:1.5};
    if (leadCorner === 'radius') return {dx:4, dz:2};
    return {dx:0, dz:0};
  }

  function validateTurningInput(input) {
    if (!OPERATIONS.has(input.operation)) throw new Error('Choose a supported machining mode.');
    if (!TURN_TYPES.has(input.turnType)) throw new Error('Choose OD or ID turning.');
    if (input.operation === 'facing' && input.turnType !== 'od') throw new Error('Facing-only mode is available for external turning.');
    const clean = {
      ...input,
      blank: number(input.blank, input.turnType === 'id' ? 'Initial bore diameter' : 'Blank diameter'),
      target: number(input.target, input.turnType === 'id' ? 'Final bore diameter' : 'Target diameter'),
      length: number(input.length, 'Turned length'),
      infeed: number(input.infeed, 'Depth of cut'),
      allowX: number(input.allowX, 'X finishing allowance', {allowZero:true}),
      allowZ: number(input.allowZ, 'Z finishing allowance', {allowZero:true}),
      speed: number(input.speed, input.speedMode === 'G96' ? 'Cutting speed' : 'Spindle speed'),
      lims: number(input.lims, 'Maximum spindle speed'),
      roughFeed: number(input.roughFeed, 'Roughing feed'),
      plungeFeed: number(input.plungeFeed, 'Plunge feed'),
      finishFeed: number(input.finishFeed, 'Finishing feed'),
      dwell: number(input.dwell, 'Chip-breaking dwell', {allowZero:true}),
      chipLength: number(input.chipLength, 'Chip-breaking path length', {allowZero:true}),
      liftOff: number(input.liftOff, 'Lift-off distance', {allowZero:true}),
      stepDia: Number(input.stepDia),
      stepLen: Number(input.stepLen),
      leadCorner: input.leadCorner || 'none'
    };
    if (!['G96','G97'].includes(input.speedMode)) throw new Error('Choose G96 or G97 spindle mode.');
    if (clean.turnType === 'od' && clean.target >= clean.blank) throw new Error('For OD turning, the target diameter must be smaller than the blank.');
    if (clean.turnType === 'id' && clean.target <= clean.blank) throw new Error('For ID turning, the final bore must be larger than the initial bore.');
    if (input.profile === 'step' || input.profile === 'profile') {
      if (!Number.isFinite(clean.stepLen) || clean.stepLen <= 0 || clean.stepLen >= clean.length) {
        throw new Error('Step length must be greater than zero and shorter than the turned length.');
      }
      const validStepDia = clean.turnType === 'od'
        ? clean.stepDia > clean.target && clean.stepDia < clean.blank
        : clean.stepDia > clean.blank && clean.stepDia < clean.target;
      if (!Number.isFinite(clean.stepDia) || !validStepDia) {
        throw new Error(`Step diameter must be between ${Math.min(clean.blank, clean.target)} and ${Math.max(clean.blank, clean.target)} mm.`);
      }
    }
    if (clean.operation !== 'facing') {
      const radialStock = Math.abs(clean.blank - clean.target) / 2;
      if ((clean.operation === 'rough' || clean.operation === 'rough_only') && clean.allowX >= radialStock) {
        throw new Error(`X finishing allowance is per side, so it must be smaller than ${radialStock} mm (half the diameter difference).`);
      }
      if (clean.allowZ >= clean.length) throw new Error('Z finishing allowance must be smaller than the turned length.');
      const corner = leadCornerGeometry(clean.leadCorner);
      if (corner.dz) {
        const firstLen = (input.profile === 'step' || input.profile === 'profile') ? clean.stepLen : clean.length;
        if (corner.dz >= firstLen) {
          throw new Error(`The front ${clean.leadCorner} needs ${corner.dz} mm of length; make the first diameter longer or choose a sharp edge.`);
        }
        if (clean.turnType === 'od' && clean.target <= corner.dx) {
          throw new Error(`The front ${clean.leadCorner} needs a target diameter larger than ${corner.dx} mm.`);
        }
      }
    }
    return clean;
  }

  function turningMetrics(input) {
    const p = validateTurningInput(input);
    const radialStock = Math.abs(p.blank - p.target) / 2;
    const roughStock = Math.max(0, radialStock - p.allowX); // FALX is a per-side (radius) allowance
    const hasRoughing = p.operation === 'rough' || p.operation === 'rough_only';
    const hasFinishing = p.operation === 'rough' || p.operation === 'finish_only';
    const roughPasses = hasRoughing ? Math.ceil(roughStock / p.infeed) : 0;
    const rpmAtBlank = p.speedMode === 'G96' ? Math.min(p.lims, Math.round(p.speed * 1000 / (Math.PI * p.blank))) : Math.round(p.speed);
    const rpmAtTarget = p.speedMode === 'G96' ? Math.min(p.lims, Math.round(p.speed * 1000 / (Math.PI * p.target))) : Math.round(p.speed);
    const minRpm = Math.min(rpmAtBlank, rpmAtTarget);
    const maxRpm = Math.max(rpmAtBlank, rpmAtTarget);
    const avgRpm = Math.max(1, (minRpm + maxRpm) / 2);
    const averageDiameter = (p.blank + p.target) / 2;
    const effectiveCuttingSpeed = p.speedMode === 'G96' ? p.speed : Math.PI * averageDiameter * p.speed / 1000;
    let seconds;
    if (p.operation === 'facing') {
      seconds = ((p.blank / 2 + 2) / (avgRpm * p.roughFeed)) * 60;
    } else {
      const roughSeconds = roughPasses * (p.length / (avgRpm * p.roughFeed)) * 60;
      const finishSeconds = hasFinishing ? (p.length / (avgRpm * p.finishFeed)) * 60 : 0;
      seconds = roughSeconds + finishSeconds + (p.includeFacing ? 6 : 0);
    }
    return {
      params:p,
      roughPasses,
      minRpm,
      maxRpm,
      mrr: Math.round(effectiveCuttingSpeed * p.infeed * p.roughFeed * 10) / 10,
      effectiveCuttingSpeed:Math.round(effectiveCuttingSpeed * 10) / 10,
      estimatedSeconds: Math.max(1, Math.round(seconds))
    };
  }

  function cycle95Call(input, contourName = 'CONTOUR1') {
    const p = validateTurningInput(input);
    const vari = cycle95Variant(p.operation, p.turnType);
    const ff1 = p.operation === 'finish_only' ? 0 : p.roughFeed;
    const ff2 = p.operation === 'finish_only' ? 0 : p.plungeFeed;
    const ff3 = p.operation === 'rough_only' ? 0 : p.finishFeed;
    const fmt = value => Number(value).toFixed(3);
    return {
      vari,
      line:`CYCLE95("${contourName}", ${fmt(p.infeed)}, ${fmt(p.allowZ)}, ${fmt(p.allowX)}, 0, ${fmt(ff1)}, ${fmt(ff2)}, ${fmt(ff3)}, ${vari}, ${fmt(p.dwell)}, ${fmt(p.chipLength)}, ${fmt(p.liftOff)})`
    };
  }

  function toolCallBlock(mode, name, number) {
    if (mode === 'number') {
      const n = Number(number);
      if (!Number.isInteger(n) || n < 1 || n > 31999) throw new Error('Tool number must be a whole number from 1 to 31999.');
      return `T${n} D1`;
    }
    const clean = String(name || '').toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 32);
    if (!clean) throw new Error('Enter a tool name.');
    return `T="${clean}" D1`;
  }

  function calculateSpeedFeed(input) {
    const diameter = number(input.diameter, 'Cutting diameter');
    const cuttingSpeed = number(input.cuttingSpeed, 'Cutting speed');
    const feed = number(input.feed, 'Feed');
    const depth = number(input.depth, 'Depth of cut');
    const radius = number(input.radius, 'Tool nose radius');
    const rpm = cuttingSpeed * 1000 / (Math.PI * diameter);
    const ra = (feed * feed / (32 * radius)) * 1000;
    return {
      rpm:Math.round(rpm),
      tableFeed:Math.round(rpm * feed),
      mrr:Math.round(cuttingSpeed * depth * feed * 10) / 10,
      ra:Math.round(ra * 100) / 100,
      rz:Math.round(ra * 4 * 100) / 100
    };
  }

  function parseToolNumber(label) {
    const match = /^\s*T\s*(\d+)\b/i.exec(String(label || ''));
    if (!match) throw new Error('Tool ID must start with a numeric T number, for example T12 or T12 (ROUGH_OD).');
    const value = Number(match[1]);
    if (!Number.isInteger(value) || value < 1 || value > 31999) throw new Error('Tool number must be from T1 to T31999.');
    return value;
  }

  function normalizeStoredTool(tool) {
    const tNo = Number.isInteger(Number(tool.tNo)) ? Number(tool.tNo) : parseToolNumber(tool.num);
    const fields = ['edge','l1','l2','rad','dir','wx','wz'];
    const result = {...tool, tNo};
    fields.forEach(key => { result[key] = Number(tool[key]); });
    if (!Number.isInteger(tNo) || tNo < 1 || !Number.isInteger(result.edge) || result.edge < 1 ||
        !fields.every(key => Number.isFinite(result[key])) || result.rad < 0 || result.dir < 1 || result.dir > 9) {
      throw new Error('Stored tool data is invalid.');
    }
    result.num = String(tool.num || `T${tNo}`);
    result.type = String(tool.type || 'Rougher');
    result.typeCode = Number(tool.typeCode) || (/finish/i.test(result.type) ? 510 : /groov/i.test(result.type) ? 520 : /thread/i.test(result.type) ? 540 : /drill/i.test(result.type) ? 200 : /mill/i.test(result.type) ? 120 : 500);
    return result;
  }

  // Builds an MPF part program that writes the offsets when it is run (AUTO or MDA).
  // $TC_DP variables can be written from an NC program; with tool management active
  // each tool must already exist on the control before the program is run.
  function buildOffsetProgram(tools, date = new Date().toISOString().slice(0,10)) {
    const clean = tools.map(normalizeStoredTool);
    const seen = new Set();
    const ascii = t => String(t).replace(/[^\x20-\x7e]/g, '?').replace(/;/g, ',');
    let text = '; SHADER7 SINUMERIK TOOL OFFSET LOADER - TOOL_OFFSETS.MPF\r\n';
    text += `; DATE: ${date} | CONTROL: SIEMENS 840D / 828D / 808D\r\n`;
    text += '; RUN ONCE IN AUTO OR MDA TO WRITE THESE OFFSETS TO THE TOOL MEMORY.\r\n';
    text += '; WITH TOOL MANAGEMENT ACTIVE, CREATE EACH TOOL ON THE CONTROL FIRST.\r\n';
    text += '; CHECK EVERY VALUE ON THE TOOL LIST BEFORE MACHINING.\r\n\r\n';
    clean.forEach(tool => {
      if (tool.tNo > 31999) throw new Error(`T${tool.tNo} is outside the Sinumerik range T1-T31999.`);
      const key = `${tool.tNo}:${tool.edge}`;
      if (seen.has(key)) throw new Error(`Duplicate T${tool.tNo} D${tool.edge} offset.`);
      seen.add(key);
      const k = `${tool.tNo},${tool.edge}`;
      text += `; --- ${ascii(tool.num)} ---\r\n`;
      text += `$TC_DP1[${k}]=${tool.typeCode} ; TOOL TYPE\r\n`;
      text += `$TC_DP2[${k}]=${tool.dir} ; CUTTING EDGE POSITION\r\n`;
      text += `$TC_DP3[${k}]=${tool.l1.toFixed(3)} ; LENGTH 1 (X)\r\n`;
      text += `$TC_DP4[${k}]=${tool.l2.toFixed(3)} ; LENGTH 2 (Z)\r\n`;
      text += `$TC_DP6[${k}]=${tool.rad.toFixed(3)} ; RADIUS\r\n`;
      text += `$TC_DP12[${k}]=${tool.wx.toFixed(3)} ; WEAR LENGTH 1 (X)\r\n`;
      text += `$TC_DP13[${k}]=${tool.wz.toFixed(3)} ; WEAR LENGTH 2 (Z)\r\n\r\n`;
    });
    return text + 'M30 ; PROGRAM END\r\n';
  }

  const api = {leadCornerGeometry, toolCallBlock, buildOffsetProgram, buildTOAArchive:buildOffsetProgram, cycle95Variant, validateTurningInput, turningMetrics, cycle95Call, calculateSpeedFeed, parseToolNumber, normalizeStoredTool};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SiemensCore = api;
})(typeof window === 'undefined' ? globalThis : window);
