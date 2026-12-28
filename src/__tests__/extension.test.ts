// Unit tests for the activate function

// Mock dependencies first
const mockNormalizeGitUrl = jest.fn();
jest.mock('normalize-git-url', () => mockNormalizeGitUrl);

const mockMakeHttpsUrl = jest.fn();
jest.mock('../makeHttpsUrl', () => ({
  makeHttpsUrl: mockMakeHttpsUrl
}));

// Mock VS Code module
const mockCommands = {
  registerCommand: jest.fn()
};

const mockExtensions = {
  getExtension: jest.fn()
};

const mockWindow = {
  activeTextEditor: null as any,
  showInformationMessage: jest.fn()
};

const mockEnv = {
  clipboard: {
    writeText: jest.fn()
  }
};

jest.mock('vscode', () => ({
  commands: mockCommands,
  extensions: mockExtensions,
  window: mockWindow,
  env: mockEnv
}), { virtual: true });

import { activate } from '../extension';

describe('extension activate function', () => {
  const mockContext = {
    subscriptions: [] as any[]
  } as any;

  beforeEach(() => {
    jest.clearAllMocks();
    mockContext.subscriptions = [];
    mockNormalizeGitUrl.mockReturnValue({
      url: 'https://github.com/test/repo',
      branch: 'main'
    });
    mockMakeHttpsUrl.mockImplementation((url: string) => url);
  });

  describe('successful permalink generation with file extensions', () => {
    let commandCallback: Function;
    const mockRepository = {
      rootUri: { fsPath: '/test/repo' },
      state: {
        remotes: [{ name: 'origin', fetchUrl: 'https://github.com/test/repo.git' }],
        submodules: []
      },
      getCommit: jest.fn().mockResolvedValue({ hash: 'abc123' })
    };

    const mockGitExtension = {
      exports: {
        getAPI: jest.fn().mockReturnValue({
          repositories: [mockRepository]
        })
      }
    };

    beforeEach(() => {
      mockExtensions.getExtension.mockReturnValue(mockGitExtension);
      activate(mockContext);
      commandCallback = mockCommands.registerCommand.mock.calls[0][1];
    });

    it('should add ?plain=1 for markdown files', async () => {
      mockWindow.activeTextEditor = {
        document: { fileName: '/test/repo/README.md' },
        selection: { start: { line: 0 }, end: { line: 0 } }
      };

      await commandCallback();
      await new Promise(resolve => setImmediate(resolve));

      expect(mockEnv.clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining('README.md?plain=1#L1')
      );
    });

    it('should not add ?plain=1 for other file types', async () => {
      mockWindow.activeTextEditor = {
        document: { fileName: '/test/repo/script.js' },
        selection: { start: { line: 0 }, end: { line: 0 } }
      };

      await commandCallback();
      await new Promise(resolve => setImmediate(resolve));

      expect(mockEnv.clipboard.writeText).toHaveBeenCalledWith(
        expect.not.stringContaining('?plain=1')
      );
    });

    it.each([
      { line: 5, character: 0, anchor: '#L6', description: 'is empty' },
      { line: 5, character: 3, anchor: '#L6', description: 'stays within one line' },
      { line: 6, character: 0, anchor: '#L6', description: 'ends at the start of the next line' },
      { line: 6, character: 1, anchor: '#L6-L7', description: 'ends in the middle of the next line' },
      { line: 10, character: 0, anchor: '#L6-L10', description: 'ends at the start of a later line' },
      { line: 10, character: 1, anchor: '#L6-L11', description: 'ends in the middle of a later line' }
    ])('should link to $anchor when the selection $description', async ({ line, character, anchor }) => {
      mockWindow.activeTextEditor = {
        document: { fileName: '/test/repo/test.js' },
        selection: { start: { line: 5, character: 0 }, end: { line, character } }
      };

      await commandCallback();
      await new Promise(resolve => setImmediate(resolve));

      expect(mockEnv.clipboard.writeText).toHaveBeenCalledWith(
        `https://github.com/test/repo/blob/abc123/test.js${anchor}`
      );
    });
  });
});
