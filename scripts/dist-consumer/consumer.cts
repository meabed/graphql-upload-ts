// Consumes the built package the way an app does, through its own name and `exports` map, to prove the published
// `dist` types and runtime work with the installed graphql major. consumer.mts is its ESM twin.
//   bun run build && bun run test:dist
import { strictEqual } from 'node:assert';
import { text } from 'node:stream/consumers';
import {
  GraphQLInputObjectType,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString,
  graphql,
  version,
} from 'graphql';
import {
  type FileUpload,
  GraphQLUpload,
  graphqlUploadExpress,
  processRequest,
  Upload,
  WriteStream,
} from 'graphql-upload-ts';
import { processRequest as processRequestFromSubpath } from 'graphql-upload-ts/process-request';
import { Upload as UploadFromSubpath } from 'graphql-upload-ts/upload';

const UploadInput = new GraphQLInputObjectType({
  name: 'UploadInput',
  fields: { file: { type: new GraphQLNonNull(GraphQLUpload) } },
});

const schema = new GraphQLSchema({
  query: new GraphQLObjectType({ name: 'Query', fields: { version: { type: GraphQLString, resolve: () => version } } }),
  mutation: new GraphQLObjectType({
    name: 'Mutation',
    fields: {
      upload: {
        type: GraphQLString,
        args: { input: { type: new GraphQLNonNull(UploadInput) } },
        resolve: async (_root, args: { input: { file: Promise<FileUpload> } }) => {
          const { filename, createReadStream } = await args.input.file;
          return `${filename}:${await text(createReadStream())}`;
        },
      },
    },
  }),
});

const capacitor = new WriteStream();
capacitor.end('a');
const upload = new Upload();
upload.resolve({
  filename: 'a.txt',
  fieldName: '1',
  mimetype: 'text/plain',
  encoding: '7bit',
  capacitor,
  createReadStream: (options) => capacitor.createReadStream(options),
});

graphql({
  schema,
  source: 'mutation ($input: UploadInput!) { upload(input: $input) }',
  variableValues: { input: { file: upload } },
}).then((result) => {
  capacitor.release();
  strictEqual(JSON.stringify(result), '{"data":{"upload":"a.txt:a"}}');
  strictEqual(typeof graphqlUploadExpress({ maxFileSize: 1 }), 'function');
  strictEqual(typeof processRequest, 'function');
  // Every entry point must share one Upload class, or GraphQLUpload rejects uploads from another entry.
  strictEqual(UploadFromSubpath, Upload);
  strictEqual(processRequestFromSubpath, processRequest);
  console.log(`dist consumer (CJS) passed with graphql ${version}`);
});
