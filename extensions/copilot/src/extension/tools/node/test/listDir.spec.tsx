/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { afterEach, beforeEach, expect, suite, test } from 'vitest';
import { IFileSystemService } from '../../../../platform/filesystem/common/fileSystemService';
import { FileType } from '../../../../platform/filesystem/common/fileTypes';
import { MockFileSystemService } from '../../../../platform/filesystem/node/test/mockFileSystemService';
import { IIgnoreService, NullIgnoreService } from '../../../../platform/ignore/common/ignoreService';
import { ITestingServicesAccessor, TestingServiceCollection } from '../../../../platform/test/node/services';
import { CancellationToken } from '../../../../util/vs/base/common/cancellation';
import { URI } from '../../../../util/vs/base/common/uri';
import { createExtensionUnitTestingServices } from '../../../test/node/services';
import { ToolName } from '../../common/toolNames';
import { IToolsService } from '../../common/toolsService';
import { toolResultToString } from './toolTestUtils';

class TestIgnoreService extends NullIgnoreService {
	private readonly ignoredUris = new Set<string>();

	setIgnoredUris(uris: URI[]): void {
		this.ignoredUris.clear();
		for (const uri of uris) {
			this.ignoredUris.add(uri.toString());
		}
	}

	override async isCopilotIgnored(file: URI): Promise<boolean> {
		return this.ignoredUris.has(file.toString());
	}
}

suite('ListDir', () => {
	let accessor: ITestingServicesAccessor;
	let collection: TestingServiceCollection;
	let fileSystemService: MockFileSystemService;
	let ignoreService: TestIgnoreService;

	const workspaceUri = URI.file('/workspace');
	const secretFileUri = URI.file('/workspace/secret.ts');
	const ignoredDirectoryUri = URI.file('/workspace/ignored');

	beforeEach(() => {
		collection = createExtensionUnitTestingServices();
		fileSystemService = new MockFileSystemService();
		ignoreService = new TestIgnoreService();
		collection.define(IFileSystemService, fileSystemService);
		collection.define(IIgnoreService, ignoreService);
		accessor = collection.createTestingAccessor();
	});

	afterEach(() => {
		accessor.dispose();
	});

	async function listDirectory(): Promise<string> {
		const result = await accessor.get(IToolsService).invokeTool(ToolName.ListDirectory, {
			input: { path: workspaceUri.fsPath },
			toolInvocationToken: null as never
		}, CancellationToken.None);
		return toolResultToString(accessor, result);
	}

	test('lists visible files and directories', async () => {
		fileSystemService.mockDirectory(workspaceUri, [
			['file.ts', FileType.File],
			['src', FileType.Directory],
		]);

		expect(await listDirectory()).toBe('file.ts\nsrc/');
	});

	test('does not list ignored files or directories', async () => {
		fileSystemService.mockDirectory(workspaceUri, [
			['file.ts', FileType.File],
			['secret.ts', FileType.File],
			['ignored', FileType.Directory],
		]);
		ignoreService.setIgnoredUris([secretFileUri, ignoredDirectoryUri]);

		expect(await listDirectory()).toBe('file.ts');
	});

	test('reports an empty folder when all entries are ignored', async () => {
		fileSystemService.mockDirectory(workspaceUri, [['secret.ts', FileType.File]]);
		ignoreService.setIgnoredUris([secretFileUri]);

		expect(await listDirectory()).toBe('Folder is empty');
	});
});
