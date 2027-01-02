declare module "sns-validator" {
	export default class MessageValidator {
		validate(
			message: object,
			callback: (error: Error | null, message?: object) => void,
		): void;
	}
}
