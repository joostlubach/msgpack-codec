import {
  decode as msgpack_decode,
  DecoderOptions,
  encode as msgpack_encode,
  EncoderOptions,
  ExtensionCodec,
} from '@msgpack/msgpack'
import { DecodeError, EncodeError } from './errors'
import { Decodable, Encoded, ExtensionTypeCodec, ExtensionTypeDowngrade } from './types'

export default class MsgpackCodec {

  private extensionCodec = new ExtensionCodec()
  private extensionChecks: Array<(input: unknown) => boolean> = []

  /** Whether the value is encoded by one of the registered extension types. */
  public isExtensionType(value: unknown) {
    return this.extensionChecks.some(check => check(value))
  }

  public encode<T>(data: T, options: Omit<EncoderOptions<never>, 'extensionCodec'> = {}): Encoded {
    try {
      return msgpack_encode(data, {
        ...options,
        extensionCodec: this.extensionCodec,
      })
    } catch (error) {
      throw new EncodeError(data, error)
    }
  }

  public decode<T>(data: Decodable, options: Omit<DecoderOptions<never>, 'extensionCodec'> = {}): T {
    try {
      return msgpack_decode(data, {
        ...options,
        extensionCodec: this.extensionCodec,
      }) as T
    } catch (error) {
      throw new DecodeError(error)
    }
  }

  public registerExtensionType<T>(type: number, {check, encode, decode}: ExtensionTypeCodec<T>) {
    // msgpack doesn't check this, but `type` can only be a byte long.
    if (type < 0 || type > 217) {
      throw new Error(`Extension type must be between 0x00 and 0xFF, got 0x${type.toString(16)}`)
    }

    this.extensionChecks.push(check)
    this.extensionCodec.register({
      type,
      encode: val => check(val) ? encode(val as T) : null,
      decode,
    })
  }

  public registerExtensionTypeDowngrade<T, U>(type: number, {check, downgrade, upgrade}: ExtensionTypeDowngrade<T, U>) {
    return this.registerExtensionType<T>(type, {
      check,
      encode: (val) => {
        const downgraded = downgrade(val as any)
        return this.encode(downgraded)
      },
      decode: (raw) => {
        const downgraded = this.decode(raw) as any
        return upgrade(downgraded) as any
      },
    })
  }

}
