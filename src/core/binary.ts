export interface EncodedCharacter {
  character: string;
  codePoint: number;
  utf8Bytes: number[];
  binary: string[];
}

export interface TextEncodingResult {
  text: string;
  characters: EncodedCharacter[];
  bytes: number[];
  binary: string;
}

export function encodeTextToBinary(text: string): TextEncodingResult {
  const encoder = new TextEncoder();
  const characters: EncodedCharacter[] = [...text].map((character) => {
    const bytes = [...encoder.encode(character)];
    return {
      character,
      codePoint: character.codePointAt(0) ?? 0,
      utf8Bytes: bytes,
      binary: bytes.map((byte) => byte.toString(2).padStart(8, '0')),
    };
  });
  const bytes = characters.flatMap((character) => character.utf8Bytes);
  return { text, characters, bytes, binary: bytes.map((byte) => byte.toString(2).padStart(8, '0')).join(' ') };
}

export function decodeBinaryToText(binary: string): string {
  const compact = binary.replace(/[^01]/g, '');
  if (!compact) return '';
  if (compact.length % 8 !== 0) throw new Error('Binary text needs complete 8-bit bytes.');
  const bytes = new Uint8Array(compact.match(/.{8}/g)?.map((byte) => Number.parseInt(byte, 2)) ?? []);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function numberToBinary(value: number, minimumBits = 8): string {
  if (!Number.isFinite(value) || !Number.isInteger(value)) throw new Error('Binary number view currently accepts whole finite numbers.');
  if (value >= 0) return value.toString(2).padStart(minimumBits, '0');
  const bits = Math.max(minimumBits, Math.ceil(Math.log2(Math.abs(value))) + 1);
  return (2 ** bits + value).toString(2).padStart(bits, '0');
}

export function binaryToNumber(binary: string, signed = false): number {
  const compact = binary.replace(/[^01]/g, '');
  if (!compact) return 0;
  const unsigned = Number.parseInt(compact, 2);
  if (!signed || compact[0] === '0') return unsigned;
  return unsigned - 2 ** compact.length;
}

export const booleanToSignal = (value: boolean): 0 | 1 => (value ? 1 : 0);
export const signalToBoolean = (value: number): boolean => value !== 0;
