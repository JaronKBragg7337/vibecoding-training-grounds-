import { binaryToNumber, decodeBinaryToText, encodeTextToBinary, numberToBinary } from './binary';

describe('binary decipher representation', () => {
  it('round-trips UTF-8 text including multibyte characters', () => {
    const text = 'A → true 🤖';
    const encoded = encodeTextToBinary(text);
    expect(decodeBinaryToText(encoded.binary)).toBe(text);
    expect(encoded.characters[0]).toMatchObject({ character: 'A', codePoint: 65, binary: ['01000001'] });
  });

  it('keeps number and binary views reversible', () => {
    expect(numberToBinary(10)).toBe('00001010');
    expect(binaryToNumber('00001010')).toBe(10);
  });

  it('rejects incomplete byte input', () => {
    expect(() => decodeBinaryToText('0101')).toThrow(/8-bit/);
  });
});
