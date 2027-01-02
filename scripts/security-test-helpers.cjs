const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const ts = require(path.join(root, "apps/web/node_modules/typescript"));

function load(relative, mocks) {
	const source = fs.readFileSync(path.join(root, relative), "utf8");
	const output = ts.transpileModule(source, {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES2022,
			esModuleInterop: true,
		},
	}).outputText;
	const module = { exports: {} };
	vm.runInNewContext(
		output,
		{
			module,
			exports: module.exports,
			Buffer,
			File,
			Blob,
			URL,
			FormData,
			TextEncoder,
			process,
			console,
			crypto: require("node:crypto").webcrypto,
			require(name) {
				if (Object.hasOwn(mocks, name)) return mocks[name];
				if (name.startsWith("node:")) return require(name);
				throw new Error(`Unexpected dependency: ${name}`);
			},
		},
		{ filename: relative },
	);
	return module.exports;
}

function chain(rows = []) {
	const q = {
		then(resolve, reject) {
			return Promise.resolve(rows).then(resolve, reject);
		},
	};
	for (const name of [
		"from",
		"leftJoin",
		"innerJoin",
		"where",
		"limit",
		"orderBy",
		"$dynamic",
	])
		q[name] = () => q;
	return q;
}

module.exports = { load, chain, root };
