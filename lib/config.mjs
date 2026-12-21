export const projects = {alpha: 'Cedar Heights', beta: 'Maple Court'};
export const accounts = {
  'alpha-designer': ['alpha', 'Designer'],
  'alpha-reviewer': ['alpha', 'Reviewer'],
  'alpha-marketing': ['alpha', 'Marketing'],
  'alpha-sales': ['alpha', 'Sales'],
  'beta-reviewer': ['beta', 'Reviewer']
};
export class DeskError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
