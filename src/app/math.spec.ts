import { sumTwoNumbers } from "./math";

describe('math', () => {
    it('should sum two numbers correctly', () => {
        expect(sumTwoNumbers(42, 27)).toBe(69);
    });
});
