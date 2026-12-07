import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if (path.endsWith('.ts')) out.push(path);
  }
  return out;
}

/**
 * I1c — every hand-written shader declares its own precision.
 *
 * WebGL's default fragment precision is mediump on some mobile GPUs; on those
 * the sky gradient bands, the fog steps and point sprites flicker as the
 * camera moves. three's built-in materials already inject `precision highp
 * float`; the ShaderMaterials in this project must do it themselves.
 *
 * The test scans the sources rather than a running context so a new custom
 * shader cannot be added without the declaration.
 */
describe('précision des shaders personnalisés', () => {
  it('déclare precision highp float dans chaque shader écrit à la main', () => {
    const files = walk('src');
    const found: { file: string; stage: string; head: string }[] = [];
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      const pattern = /(vertexShader|fragmentShader):\s*`([\s\S]*?)`/g;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(source))) {
        found.push({ file, stage: match[1], head: match[2].trimStart().slice(0, 40) });
      }
    }
    // Guard against a regex/refactor silently matching nothing.
    expect(found.length).toBeGreaterThanOrEqual(5);
    const missing = found.filter((shader) => !/^\s*precision\s+highp\s+float\s*;/.test(shader.head));
    expect(
      missing.map((shader) => `${shader.file} ${shader.stage}`),
      'shaders sans precision highp float',
    ).toEqual([]);
  });
});
